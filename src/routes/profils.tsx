import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import { ArrowLeft, Check, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { Logo } from "@/components/nocturia/Logo";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { CINEMA_EASE, CinemaReveal } from "@/components/nocturia/CinemaMotion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProfileEditor } from "@/components/profiles/ProfileEditor";
import { useProfile, type NocturiaProfile } from "@/lib/profiles";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl } from "@/lib/discord-avatar";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/profils")({
  head: () => ({
    meta: [
      { title: "Qui regarde ? — Nocturia" },
      { name: "description", content: "Choisis ton profil Nocturia." },
      { property: "og:title", content: "Qui regarde ? — Nocturia" },
      {
        property: "og:description",
        content: "Chaque profil garde sa liste, ses favoris et sa progression.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Profils,
});

const DEFAULT_GRADIENT = "bg-gradient-to-br from-primary via-purple-600 to-indigo-900";

function Profils() {
  const { profiles, activeProfileId, canCreate, freeSlots, deleteProfile, selectProfile } =
    useProfile();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [manageMode, setManageMode] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleCreate = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const handleEdit = (id: string) => {
    setEditing(id);
    setEditorOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (deletingId) {
      void deleteProfile(deletingId);
    }
    setDeletingId(null);
  };

  const handleSave = () => {
    setEditorOpen(false);
    setEditing(null);
  };

  const resolveAvatar = (profile: NocturiaProfile): string | null => {
    if (profile.avatarSource === "anilist" && profile.avatarUrl) {
      return profile.avatarUrl;
    }
    if (profile.avatarSource === "discord") {
      return (
        buildDiscordAvatarUrl(user?.discordId, profile.avatarUrl ?? user?.avatar, 256) ??
        user?.discordAvatarUrl ??
        null
      );
    }
    return null;
  };

  const deletingProfile = deletingId ? profiles.find((p) => p.id === deletingId) : null;

  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 pb-20 pt-24 sm:px-6 lg:px-10">
      {/* Ambiance salle de cinéma + halo violet subtil */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div
          className="absolute left-1/2 top-1/4 h-[28rem] w-[46rem] -translate-x-1/2 rounded-full opacity-18 blur-[150px]"
          style={{ backgroundColor: "var(--primary)" }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_25%,var(--background)_80%)]" />
      </div>

      {/* Barre supérieure discrète */}
      <div className="mb-8 flex w-full max-w-4xl items-center justify-between">
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-4 text-xs font-semibold text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Accueil</span>
        </Link>

        <Link to="/" aria-label="Nocturia">
          <Logo size="md" />
        </Link>

        {profiles.length > 0 ? (
          <button
            type="button"
            onClick={() => setManageMode((m) => !m)}
            aria-pressed={manageMode}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold transition-all active:scale-95",
              manageMode
                ? "bg-primary text-primary-foreground shadow-[0_8px_24px_-10px_var(--primary)]"
                : "border border-white/[0.1] bg-white/[0.04] text-foreground hover:border-white/25 hover:bg-white/[0.08]",
            )}
          >
            {manageMode ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Terminer</span>
              </>
            ) : (
              <>
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Gérer</span>
              </>
            )}
          </button>
        ) : (
          <div className="w-20" />
        )}
      </div>

      {profiles.length === 0 ? (
        <CinemaReveal
          immediate
          className="w-full max-w-md rounded-[2rem] border border-white/[0.1] bg-surface/90 p-8 text-center shadow-[0_28px_80px_-24px_rgba(0,0,0,0.8)] backdrop-blur-2xl sm:p-10"
        >
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-primary/30 bg-primary/15 text-primary">
            <Plus className="h-7 w-7" />
          </div>
          <h1 className="mt-6 font-serif text-3xl font-medium tracking-tight text-foreground">
            Aucun profil pour le moment
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
            Crée ton premier profil pour démarrer. Chaque profil garde sa propre liste, ses favoris
            et sa reprise de lecture.
          </p>
          <button
            type="button"
            onClick={handleCreate}
            className="nx-gradient-btn mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span>Créer mon profil</span>
          </button>
        </CinemaReveal>
      ) : (
        <div className="w-full max-w-4xl text-center">
          <CinemaReveal immediate>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
              {manageMode ? "Gestion des profils" : "Sélection du profil"}
            </p>
            <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              {manageMode ? "Modifier les profils" : "Qui regarde ?"}
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
              {manageMode
                ? "Clique sur un profil pour changer son pseudo, son avatar ou sa bannière."
                : "Chaque profil conserve sa propre liste, ses favoris et sa progression."}
            </p>
          </CinemaReveal>

          {/* Grille responsive : 2 colonnes tactiles sur mobile, rangée cinéma centrée sur PC */}
          <div className="mx-auto mt-10 grid max-w-sm grid-cols-2 gap-5 sm:mt-12 sm:flex sm:max-w-none sm:flex-wrap sm:justify-center sm:gap-8 lg:gap-10">
            {profiles.map((p, idx) => {
              const isActive = p.id === activeProfileId;
              const imgUrl = resolveAvatar(p);
              const initial = p.name.trim().charAt(0).toUpperCase() || "?";

              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 18, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.42, delay: idx * 0.06, ease: CINEMA_EASE }}
                  className="group relative flex flex-col items-center sm:w-40 lg:w-44"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (manageMode) {
                        handleEdit(p.id);
                      } else {
                        selectProfile(p.id);
                        void navigate({ to: "/" });
                      }
                    }}
                    aria-label={
                      manageMode
                        ? `Modifier le profil ${p.name}`
                        : `Continuer en tant que ${p.name}`
                    }
                    className={cn(
                      "relative aspect-square w-full overflow-hidden rounded-3xl border bg-surface shadow-[0_22px_50px_-18px_rgba(0,0,0,0.85)] transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.97]",
                      isActive && !manageMode
                        ? "border-primary/70 ring-2 ring-primary/45 ring-offset-4 ring-offset-background"
                        : "border-white/[0.1] group-hover:-translate-y-1.5 group-hover:border-primary/60 group-hover:shadow-[0_28px_60px_-18px_color-mix(in_oklab,var(--primary)_45%,transparent)]",
                    )}
                  >
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = "https://cdn.discordapp.com/embed/avatars/0.png";
                        }}
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                    ) : p.avatarSource === "discord" ? (
                      <div className="flex h-full w-full items-center justify-center bg-discord/20 text-discord">
                        <DiscordIcon className="h-12 w-12" />
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "flex h-full w-full items-center justify-center font-serif text-5xl font-medium text-white",
                          p.accentGradient || DEFAULT_GRADIENT,
                        )}
                      >
                        {initial}
                      </div>
                    )}

                    {/* Voile discret en bas pour le relief */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/55 to-transparent"
                    />

                    {/* Indicateur Actif en mode normal */}
                    {isActive && !manageMode ? (
                      <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-black/70 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white backdrop-blur-md">
                        Actif
                      </span>
                    ) : null}

                    {/* Overlay d'édition en mode gestion */}
                    {manageMode ? (
                      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/55 backdrop-blur-[2px] transition-colors group-hover:bg-black/45">
                        <span className="grid h-12 w-12 place-items-center rounded-full border border-white/25 bg-black/50 text-white shadow-lg">
                          <Pencil className="h-5 w-5" />
                        </span>
                        <span className="text-[11px] font-semibold text-white/90">Modifier</span>
                      </span>
                    ) : null}
                  </button>

                  {/* Bouton supprimer en mode gestion (uniquement profils secondaires) */}
                  {manageMode && !p.isPrimary ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeletingId(p.id);
                      }}
                      aria-label={`Supprimer ${p.name}`}
                      className="absolute -right-2 -top-2 z-10 grid h-9 w-9 place-items-center rounded-full border border-rose-400/35 bg-[#161018]/95 text-rose-300 shadow-lg backdrop-blur-md transition-colors hover:bg-rose-500 hover:text-white active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}

                  <p className="mt-3.5 w-full truncate text-base font-semibold text-foreground transition-colors group-hover:text-primary sm:text-lg">
                    {p.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {p.isPrimary ? "Profil principal" : p.bio ? p.bio.slice(0, 26) : "Profil"}
                  </p>
                </motion.div>
              );
            })}

            {/* Carte Nouveau profil */}
            {canCreate ? (
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.42, delay: profiles.length * 0.06, ease: CINEMA_EASE }}
                className="flex flex-col items-center sm:w-40 lg:w-44"
              >
                <button
                  type="button"
                  onClick={handleCreate}
                  className="group flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-white/[0.16] bg-white/[0.025] transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/60 hover:bg-primary/[0.08] active:scale-[0.97]"
                >
                  <span className="grid h-14 w-14 place-items-center rounded-full border border-white/[0.12] bg-white/[0.05] text-foreground transition-colors group-hover:border-primary/40 group-hover:bg-primary group-hover:text-primary-foreground">
                    <Plus className="h-6 w-6" />
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground group-hover:text-foreground">
                    Ajouter
                  </span>
                </button>
                <p className="mt-3.5 text-base font-semibold text-foreground/85 sm:text-lg">
                  Nouveau profil
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {freeSlots} place{freeSlots > 1 ? "s" : ""} libre{freeSlots > 1 ? "s" : ""} sur 4
                </p>
              </motion.div>
            ) : null}
          </div>

          {/* Pied de page synchronisé Discord */}
          <div className="mx-auto mt-14 flex max-w-lg flex-col items-center gap-4 border-t border-white/[0.08] pt-8">
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Tes profils, ta liste et ta reprise de lecture sont synchronisés via ton compte
              Discord, sur tous tes appareils.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {activeProfileId ? (
                <Link
                  to="/profil"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-5 text-xs font-semibold text-foreground transition-colors hover:border-white/25 hover:bg-white/[0.09]"
                >
                  Voir mon profil actif
                </Link>
              ) : null}
              <a
                href="https://discord.gg/B2umQkPBFS"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-5 text-xs font-semibold text-foreground transition-colors hover:border-discord/50 hover:bg-discord/15"
              >
                <DiscordIcon className="h-4 w-4 text-discord" />
                <span>Communauté Discord</span>
              </a>
            </div>
          </div>
        </div>
      )}

      <ProfileEditor
        open={editorOpen}
        onClose={handleSave}
        profile={editing ? (profiles.find((p) => p.id === editing) ?? undefined) : undefined}
        onSave={handleSave}
      />

      {deletingProfile ? (
        <Dialog open onOpenChange={() => setDeletingId(null)}>
          <DialogContent className="rounded-3xl border border-white/[0.1] bg-[#0f0f15]/95 p-6 text-center backdrop-blur-2xl sm:max-w-sm">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose-500/15 text-rose-400">
              <Trash2 className="h-5 w-5" />
            </div>
            <DialogTitle className="mt-2 font-serif text-2xl font-medium">
              Supprimer « {deletingProfile.name} » ?
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Cette action est définitive : la liste et l'historique associés à ce profil seront
              effacés.
            </DialogDescription>
            <DialogFooter className="mt-4 flex-row justify-center gap-2.5 sm:justify-center">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="h-11 flex-1 rounded-full border border-white/[0.12] bg-white/[0.04] px-5 text-sm font-medium text-foreground transition-colors hover:bg-white/[0.09]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="h-11 flex-1 rounded-full bg-rose-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-400"
              >
                Supprimer
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
