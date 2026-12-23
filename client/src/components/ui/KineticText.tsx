import { motion } from 'framer-motion';

interface KineticHeadingProps {
  text: string;
  className?: string;
  delay?: number;
  reducedMotion?: boolean;
}

export function KineticHeading({
  text,
  className = '',
  delay = 0,
  reducedMotion = false,
}: KineticHeadingProps) {
  if (reducedMotion) {
    return <h1 className={className}>{text}</h1>;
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
                initial={{ opacity: 0, y: 28, scale: 0.92, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                transition={{
                  duration: 0.52,
                  delay: delay + idx * 0.032,
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={{
                  y: -4,
                  scale: 1.06,
                  transition: { duration: 0.18 },
                }}
                className="inline-block"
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
