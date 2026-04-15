import { motion } from "framer-motion";

export function TypingIndicator({ users }: { users: string[] }) {
  if (!users.length) return null;

  return (
    <div className="flex items-center gap-2 px-4 pb-2 text-xs text-[var(--text-muted)]">
      <motion.span
        animate={{ opacity: [0.2, 1, 0.2] }}
        transition={{ duration: 1.2, repeat: Infinity }}
        className="text-cyan-300"
      >
        ...
      </motion.span>
      <span>{users.join(", ")} is typing</span>
    </div>
  );
}
