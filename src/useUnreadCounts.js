import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { loadLastSeenMap } from './unreadTracker';
import { initDeviceNotificationPermission, sendDeviceNotification } from './deviceNotifications';

/**
 * Live WhatsApp-style unread & activity counters + real-time device notifications
 * for Public Chat, Gaming Rooms, Friends DMs, Friend Requests, Groups, and Matchmaking.
 */
export function useUnreadCounts(user) {
  const [seenTick, setSeenTick] = useState(0);
  const [publicMsgs, setPublicMsgs] = useState([]);
  const [incomingReqs, setIncomingReqs] = useState(0);
  const [friendChats, setFriendChats] = useState([]);
  const [friendLastMsgs, setFriendLastMsgs] = useState({});
  const [matchWaiting, setMatchWaiting] = useState(0);
  const [voiceActive, setVoiceActive] = useState(0);
  const [groupDocs, setGroupDocs] = useState([]);

  const bootTimeRef = useRef(Date.now());
  const notifiedIdsRef = useRef(new Set());

  const notifyOnce = (key, payload) => {
    if (!key || notifiedIdsRef.current.has(key)) return;
    notifiedIdsRef.current.add(key);
    if (notifiedIdsRef.current.size > 400) {
      const first = notifiedIdsRef.current.values().next().value;
      if (first) notifiedIdsRef.current.delete(first);
    }
    sendDeviceNotification(payload);
  };

  useEffect(() => {
    if (user) {
      bootTimeRef.current = Date.now();
      initDeviceNotificationPermission();
    }
  }, [user?.uid]);

  useEffect(() => {
    const bump = () => setSeenTick((t) => t + 1);
    window.addEventListener('chategy-seen-updated', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('chategy-seen-updated', bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  // 1. Public & 20 Gaming Rooms recent messages
  useEffect(() => {
    if (!user) {
      setPublicMsgs([]);
      return undefined;
    }
    const q = query(collection(db, 'communityMessages'), orderBy('createdAt', 'desc'), limit(80));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setPublicMsgs(docs);
        for (const m of docs) {
          if (!m || m.senderId === user.uid || m.isAi) continue;
          const ts = Number(m.createdAt || 0);
          if (ts <= bootTimeRef.current) continue;
          const rawRoom = String(m.room || 'general');
          const sender = String(m.senderName || 'مستخدم ChatEGY').trim();
          const body = String(m.text || (m.imageData ? '📷 صورة جديدة' : m.audioData ? '🎤 رسالة صوتية' : 'رسالة جديدة')).trim();
          const isGeneral = rawRoom === 'general' || rawRoom === 'public';
          notifyOnce(`pub_${m.id}`, {
            title: isGeneral ? `💬 الشات العام • ${sender}` : `🎮 غرفة ${rawRoom.replace(/^gaming:/, '')} • ${sender}`,
            body,
            tag: `chategy-${rawRoom}`
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, [user]);

  // 2. Incoming friend requests
  useEffect(() => {
    if (!user) {
      setIncomingReqs(0);
      return undefined;
    }
    const q = query(
      collection(db, 'friendRequests'),
      where('toUid', '==', user.uid),
      where('status', '==', 'pending')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setIncomingReqs(snap.size);
        for (const d of snap.docs) {
          const req = d.data();
          const ts = Number(req?.createdAt || 0);
          if (ts > bootTimeRef.current) {
            notifyOnce(`freq_${d.id}`, {
              title: '🤝 طلب صداقة جديد — ChatEGY',
              body: `${req?.fromName || 'مستخدم'} بعتلك طلب صداقة!`,
              tag: `chategy-req-${d.id}`
            });
          }
        }
      },
      () => setIncomingReqs(0)
    );
    return () => unsub();
  }, [user]);

  // 3. Friend chats list + recent messages per friend chat (up to 15)
  useEffect(() => {
    if (!user) {
      setFriendChats([]);
      return undefined;
    }
    const q = query(
      collection(db, 'friendChats'),
      where('participantIds', 'array-contains', user.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setFriendChats(snap.docs.map((d) => d.id)),
      () => setFriendChats([])
    );
    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!user || friendChats.length === 0) {
      setFriendLastMsgs({});
      return undefined;
    }
    const unsubs = friendChats.slice(0, 15).map((chatId) => {
      const q = query(
        collection(db, 'friendChats', chatId, 'messages'),
        orderBy('createdAt', 'desc'),
        limit(20)
      );
      return onSnapshot(
        q,
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setFriendLastMsgs((prev) => ({ ...prev, [chatId]: list }));
          for (const m of list) {
            if (!m || m.senderId === user.uid || m.isAi) continue;
            const ts = Number(m.createdAt || 0);
            if (ts <= bootTimeRef.current) continue;
            const sender = String(m.senderName || 'صديقك').trim();
            const body = String(m.text || (m.imageData ? '📷 صورة جديدة' : m.audioData ? '🎤 رسالة صوتية' : 'رسالة خاصة جديدة')).trim();
            notifyOnce(`fr_${chatId}_${m.id}`, {
              title: `💌 ${sender}`,
              body,
              tag: `chategy-friend-${chatId}`
            });
          }
        },
        () => {}
      );
    });
    return () => unsubs.forEach((u) => u());
  }, [user, friendChats.join(',')]);

  // 4. Live Matchmaking queue waiting count (< 3 min)
  useEffect(() => {
    if (!user) {
      setMatchWaiting(0);
      return undefined;
    }
    const q = query(collection(db, 'matchQueue'), where('status', '==', 'waiting'), limit(15));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const others = snap.docs.filter((d) => {
          if (d.id === user.uid) return false;
          const ts = Number(d.data()?.createdAt || 0);
          return ts > 0 && now - ts < 3 * 60 * 1000;
        });
        setMatchWaiting(others.length);
        for (const d of others) {
          const data = d.data();
          const ts = Number(data?.createdAt || 0);
          if (ts > bootTimeRef.current) {
            notifyOnce(`match_${d.id}_${ts}`, {
              title: '⚡ ماتشميكنج — ChatEGY',
              body: `${data?.displayName || 'مستخدم'} بيدور على شات عشوائي دلوقتي!`,
              tag: 'chategy-matchmaking'
            });
          }
        }
      },
      () => setMatchWaiting(0)
    );
    return () => unsub();
  }, [user]);

  // 5. Live Voice Rooms active participants count
  useEffect(() => {
    if (!user) {
      setVoiceActive(0);
      return undefined;
    }
    const rooms = ['lounge', 'gaming', 'music', 'football', 'night'];
    const counts = {};
    const unsubs = rooms.map((roomId) =>
      onSnapshot(
        collection(db, 'voiceRooms', roomId, 'members'),
        (snap) => {
          const now = Date.now();
          counts[roomId] = snap.docs.filter((d) => {
            const ts = Number(d.data()?.updatedAt || d.data()?.joinedAt || 0);
            return ts === 0 || now - ts < 5 * 60 * 1000;
          }).length;
          setVoiceActive(Object.values(counts).reduce((a, b) => a + b, 0));
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [user]);

  // 6. User's groups / study rooms unread check + live notification
  useEffect(() => {
    if (!user) {
      setGroupDocs([]);
      return undefined;
    }
    const q = query(
      collection(db, 'groups'),
      where('memberUids', 'array-contains', user.uid),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setGroupDocs(list);
        for (const g of list) {
          const updated = Number(g.lastMessageAt || g.updatedAt || 0);
          if (updated > bootTimeRef.current && g.lastSenderId && g.lastSenderId !== user.uid) {
            notifyOnce(`grp_${g.id}_${updated}`, {
              title: `👥 ${g.name || 'مجموعة ChatEGY'}`,
              body: String(g.lastMessageText || 'رسالة جديدة في المجموعة').trim(),
              tag: `chategy-group-${g.id}`
            });
          }
        }
      },
      () => setGroupDocs([])
    );
    return () => unsub();
  }, [user]);

  return useMemo(() => {
    if (!user) {
      return {
        publicUnread: 0,
        gamingUnread: 0,
        storesUnread: 0,
        friendsUnread: 0,
        matchWaiting: 0,
        voiceActive: 0,
        groupsUnread: 0,
        totalUnread: 0
      };
    }
    const seen = loadLastSeenMap();
    const myUid = user.uid;

    const pubSeen = Number(seen.public || 0);
    let publicUnread = 0;
    let gamingUnread = 0;
    let storesUnread = 0;

    for (const m of publicMsgs) {
      if (!m || m.senderId === myUid || m.isAi) continue;
      const ts = Number(m.createdAt || 0);
      const rawRoom = String(m.room || 'general');
      if (rawRoom === 'general' || rawRoom === 'public') {
        if (ts > pubSeen) publicUnread += 1;
      } else if (rawRoom.startsWith('store_')) {
        const sSeen = Number(seen[`store:${rawRoom}`] || 0);
        if (ts > sSeen) storesUnread += 1;
      } else {
        const cleanId = rawRoom.replace(/^gaming:/, '');
        const gSeen = Number(seen[`gaming:${cleanId}`] || 0);
        if (ts > gSeen) gamingUnread += 1;
      }
    }

    let friendsMsgUnread = 0;
    for (const [chatId, list] of Object.entries(friendLastMsgs)) {
      const fSeen = Number(seen[`friend:${chatId}`] || 0);
      for (const m of list || []) {
        if (!m || m.senderId === myUid || m.isAi) continue;
        if (Number(m.createdAt || 0) > fSeen) friendsMsgUnread += 1;
      }
    }
    const friendsUnread = incomingReqs + friendsMsgUnread;

    let groupsUnread = 0;
    for (const g of groupDocs) {
      const gSeen = Number(seen[`group:${g.id}`] || 0);
      const updated = Number(g.lastMessageAt || g.updatedAt || 0);
      if (updated > gSeen && g.lastSenderId !== myUid) groupsUnread += 1;
    }

    const totalUnread =
      publicUnread + gamingUnread + storesUnread + friendsUnread + matchWaiting + groupsUnread;

    return {
      publicUnread,
      gamingUnread,
      storesUnread,
      friendsUnread,
      matchWaiting,
      voiceActive,
      groupsUnread,
      totalUnread
    };
  }, [user, seenTick, publicMsgs, incomingReqs, friendLastMsgs, matchWaiting, voiceActive, groupDocs]);
}
