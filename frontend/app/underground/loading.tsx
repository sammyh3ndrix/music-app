export default function Loading() {
  return (
    <div className="flex-1 flex items-center justify-center min-h-[60vh]">
      <div className="flex flex-col items-center gap-4">
        <div className="w-10 h-10 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: "rgba(168,85,247,0.3)", borderTopColor: "transparent" }} />
        <p className="text-sm font-bold" style={{ color: "rgba(255,255,255,0.3)" }}>Loading...</p>
      </div>
    </div>
  );
}
