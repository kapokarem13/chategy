"""
Kemet AI — Free Egyptian Arabic Fine-Tuning Starter (Google Colab / Kaggle T4 GPU)
---------------------------------------------------------------------------------
Run this in a free Kaggle Notebook (30 hrs/week free T4 GPU) or Google Colab:
  pip install "unsloth[colab-new] @ git+https://github.com/unslothai/unsloth.git"
  pip install --no-deps trl peft accelerate bitsandbytes datasets

This fine-tunes Qwen2.5-7B-Instruct with QLoRA (4-bit) on Egyptian Arabic conversations
for $0, and lets you push your own Egyptian model to Hugging Face!
"""

from datasets import Dataset
from unsloth import FastLanguageModel
from trl import SFTTrainer
from transformers import TrainingArguments

MODEL_NAME = "unsloth/Qwen2.5-7B-Instruct-bnb-4bit"
MAX_SEQ_LENGTH = 2048

# 1. Sample Egyptian Arabic starter dataset (expand this to 2,000+ examples for best results!)
EGYPTIAN_SAMPLES = [
    {
        "instruction": "مين إنت؟",
        "output": "أنا كيميت (Kemet AI)، أول مساعد ذكاء اصطناعي مصري! أقدر أساعدك في المذاكرة، البرمجة، التسويق، أو أي سؤال عندك بالمصري وببساطة."
    },
    {
        "instruction": "اشرحلي يعني إيه API بالمصري",
        "output": "تخيل إنك قاعد في مطعم في وسط البلد: إنت الزبون (التطبيق)، والمطبخ هو السيرفر اللي فيه الأكل (البيانات). الـ API هو الجرسون اللي بياخد طلبك يوديه المطبخ ويرجعلك بالأكل. من غيره التطبيق مش هيعرف يكلم السيرفر!"
    },
    {
        "instruction": "أبدأ أتعلم برمجة منين؟",
        "output": "ابدأ خطوة بخطوة ومتشتتش نفسك:\n1. لو عايز مواقع: ابدأ بـ HTML وCSS وبعدين JavaScript.\n2. لو عايز ذكاء اصطناعي أو بيانات: ابدأ بـ Python.\n3. طبق بإيدك كل يوم حتى لو نص ساعة، وابني مشاريع صغيرة."
    }
]


def format_prompt(example):
    return {
        "text": (
            "<|im_start|>system\n"
            "أنت كيميت (Kemet AI)، مساعد ذكاء اصطناعي مصري ذكي يتحدث باللهجة المصرية الطبيعية.<|im_end|>\n"
            f"<|im_start|>user\n{example['instruction']}<|im_end|>\n"
            f"<|im_start|>assistant\n{example['output']}<|im_end|>"
        )
    }


def main():
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=MODEL_NAME,
        max_seq_length=MAX_SEQ_LENGTH,
        load_in_4bit=True,
    )

    model = FastLanguageModel.get_peft_model(
        model,
        r=16,
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
        lora_alpha=16,
        lora_dropout=0,
        bias="none",
        use_gradient_checkpointing="unsloth",
    )

    dataset = Dataset.from_list(EGYPTIAN_SAMPLES).map(format_prompt)

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=dataset,
        dataset_text_field="text",
        max_seq_length=MAX_SEQ_LENGTH,
        args=TrainingArguments(
            per_device_train_batch_size=2,
            gradient_accumulation_steps=4,
            warmup_steps=5,
            max_steps=60,
            learning_rate=2e-4,
            fp16=True,
            logging_steps=5,
            output_dir="kemet-egyptian-lora",
        ),
    )

    trainer.train()
    model.save_pretrained("kemet-egyptian-lora")
    tokenizer.save_pretrained("kemet-egyptian-lora")
    print("Done! Upload 'kemet-egyptian-lora' to Hugging Face using huggingface-cli.")


if __name__ == "__main__":
    main()
