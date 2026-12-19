export function ErrorNote({ message }: { message?: string }) {
  return (
    <div className="rounded-[24px] border border-white/12 bg-white/[0.045] p-6 text-center text-sm text-white/70 backdrop-blur-xl sm:p-8">
      Impossible de charger les données AniList pour le moment{message ? ` (${message})` : ""}.
      Réessayez dans un instant.
    </div>
  );
}
