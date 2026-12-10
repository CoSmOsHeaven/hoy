import { motion } from "motion/react-sync";

/** Un sol en línea fina que asoma sobre el horizonte: el premio por vaciar Hoy. */
export default function Amanecer() {
  const rayos = [
    "M32 4v5",
    "M14 11l3.2 3.6",
    "M50 11l-3.2 3.6",
    "M6 26h5",
    "M53 26h5",
  ];
  return (
    <svg className="amanecer" viewBox="0 0 64 40" aria-hidden>
      <defs>
        {/* Lo que queda por debajo del horizonte no se ve. */}
        <clipPath id="sobre-el-horizonte">
          <rect x="0" y="0" width="64" height="32" />
        </clipPath>
      </defs>
      <g clipPath="url(#sobre-el-horizonte)">
        <motion.circle
          cx="32"
          cy="32"
          r="11"
          initial={{ y: 16 }}
          animate={{ y: 0 }}
          transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </g>
      {rayos.map((d, i) => (
        <motion.path
          key={d}
          d={d}
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ delay: 0.75 + i * 0.07, duration: 0.35, ease: "easeOut" }}
        />
      ))}
      <path className="amanecer-horizonte" d="M2 32h60" />
    </svg>
  );
}
