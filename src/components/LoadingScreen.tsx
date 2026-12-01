interface LoadingScreenProps {
  progress: number;
  tip: string;
}

export function LoadingScreen({ progress, tip }: LoadingScreenProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div className="fixed inset-0 z-40 bg-[#050709] flex flex-col justify-between p-8 md:p-14 pointer-events-auto">
      <div className="text-xs tracking-[0.24em] text-[#7c8c94] uppercase">
        Abandoned Hospital · Containment Zone
      </div>

      <div className="max-w-xl w-full mx-auto">
        <h2 className="font-display text-2xl sm:text-3xl tracking-[0.16em] text-[#eef2f3] uppercase">
          Entering St. Jude Ward
        </h2>
        <p className="mt-3 text-sm text-[#9aa8af] leading-relaxed">{tip}</p>

        <div className="mt-8">
          <div className="flex items-center justify-between text-xs font-mono-tabular text-[#9aa8af] mb-2">
            <span>Loading Sector Geometry & Audio</span>
            <span>{clamped}%</span>
          </div>
          <div className="w-full h-2 bg-[#14191e] border border-[#263038] overflow-hidden">
            <div
              className="h-full bg-[#9e1b1b] transition-all duration-150"
              style={{ width: `${clamped}%` }}
            />
          </div>
        </div>
      </div>

      <div className="text-xs text-[#64737b] tracking-wider">
        Objective: Recover 5 generator components, restore basement power, and escape via the Forest Gate.
      </div>
    </div>
  );
}
