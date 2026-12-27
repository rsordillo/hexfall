const COLORS = ['#f59e0b', '#16a34a', '#2563eb', '#db2777', '#7c3aed', '#ea580c'];

export default function ConfettiBurst({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div className="confetti-burst" aria-hidden>
      {Array.from({ length: 18 }, (_, index) => {
        const left = 6 + ((index * 17) % 88);
        const drift = `${(index % 2 === 0 ? 1 : -1) * (8 + (index % 5) * 4)}px`;
        return (
          <span
            key={index}
            style={{
              left: `${left}%`,
              background: COLORS[index % COLORS.length],
              animationDelay: `${(index % 6) * 40}ms`,
              ['--drift' as string]: drift,
            }}
          />
        );
      })}
      {Array.from({ length: 6 }, (_, index) => (
        <span
          key={`spark-${index}`}
          className="sparkle"
          style={{
            left: `${18 + index * 12}%`,
            top: `${22 + (index % 3) * 10}%`,
            background: COLORS[(index + 2) % COLORS.length],
            animationDelay: `${index * 50}ms`,
          }}
        />
      ))}
    </div>
  );
}
