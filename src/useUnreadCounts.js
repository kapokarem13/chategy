import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { loadLastSeenMap } from './unreadTracker';

/**
 * Live WhatsApp-style unread & activity counters for Home Dashboard & Bottom Navigation.
 * Uses the EXACT same localStorage keys as CommunityChatModal & GroupChatPanel:
 *   - Public Chat: 'public'
 *   - Gaming Room: 'gaming:<roomId>'
 *   - Friend Chat: 'friend:<chatId>'
 *   - Group / Study Room: 'group:<groupId>'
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
      (snap) => setPublicMsgs(snap.docs.map((d) => d.data())),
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
      (snap) => setIncomingReqs(snap.size),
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
          const list = snap.docs.map((d) => d.data());
          setFriendLastMsgs((prev) => ({ ...prev, [chatId]: list }));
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

  // 6. User's groups / study rooms unread check
  useEffect(() => {
    if (!user) {
      setGroupDocs([]);
      return undefined;
    }
    const q = query(
      collection(db, 'communityGroups'),
      where('memberIds', 'array-contains', user.uid),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setGroupDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => setGroupDocs([])
    );
    return () => unsub();
  }, [user]);

  return useMemo(() => {
    if (!user) {
      return {
        publicUnread: 0,
        gamingUnread: 0,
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

    for (const m of publicMsgs) {
      if (!m || m.senderId === myUid || m.isAi) continue;
      const ts = Number(m.createdAt || 0);
      const rawRoom = String(m.room || 'general');
      if (rawRoom === 'general' || rawRoom === 'public') {
        if (ts > pubSeen) publicUnread += 1;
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

    const totalUnread = publicUnread + gamingUnread + friendsUnread + matchWaiting + groupsUnread;

    return {
      publicUnread,
      gamingUnread,
      friendsUnread,
      matchWaiting,
      voiceActive,
      groupsUnread,
      totalUnread
    };
  }, [user, seenTick, publicMsgs, incomingReqs, friendLastMsgs, matchWaiting, voiceActive, groupDocs]);
}
