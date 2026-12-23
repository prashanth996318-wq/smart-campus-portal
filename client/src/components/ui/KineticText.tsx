import { motion } from 'framer-motion';

interface KineticHeadingProps {
  text: string;
  className?: string;
  charClassName?: string;
  delay?: number;
  reducedMotion?: boolean;
}

export function KineticHeading({
  text,
  className = '',
  charClassName = 'text-gradient-cyber',
  delay = 0,
  reducedMotion = false,
}: KineticHeadingProps) {
  if (reducedMotion) {
    return (
      <h1 className={className}>
        <span className={charClassName}>{text}</span>
      </h1>
    );
  }

  const words = text.split(' ');
  let charIndex = 0;

  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, wIdx) => (
        <span key={`${word}-${wIdx}`} className="inline-block whitespace-nowrap">
          {word.split('').map((char) => {
            const idx = charIndex++;
            return (
              <motion.span
                key={`${char}-${idx}`}
                initial={{ opacity: 0, y: 24, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.48,
                  delay: delay + idx * 0.03,
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={{
                  y: -4,
                  scale: 1.06,
                  transition: { duration: 0.16 },
                }}
                className={`inline-block will-change-transform ${charClassName}`}
              >
                {char}
              </motion.span>
            );
          })}
          {wIdx < words.length - 1 ? <span className="inline-block">&nbsp;</span> : null}
        </span>
      ))}
    </h1>
  );
}
