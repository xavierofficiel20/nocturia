import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import { ArrowLeft, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { Logo } from "@/components/nocturia/Logo";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { PosterWallBackdrop } from "@/components/nocturia/PosterWallBackdrop";
import { CINEMA_EASE } from "@/components/nocturia/CinemaMotion";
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
import { buildNoIndexHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/profils")({
  head: () =>
    buildNoIndexHead({
      title: "Qui regarde ? — Nocturia",
      description: "Choisis ton profil Nocturia.",
    }),
  component: Profils,
});

const DEFAULT_GRADIENT = "bg-gradient-to-br from-primary via-purple-600 to-indigo-900";

function Profils() {
  const { profiles, activeProfileId, canCreate, deleteProfile, selectProfile } = useProfile();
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
        user?.discordAvatarUrl ??
        buildDiscordAvatarUrl(
          user?.discordId ?? user?.id,
          profile.avatarUrl ?? user?.avatar,
          256,
        ) ??
        null
      );
    }
    return null;
  };

  const deletingProfile = deletingId ? profiles.find((p) => p.id === deletingId) : null;

  return (
    <div
      data-testid="profils-page"
      className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#14192c] via-[#17162a] to-[#111524] px-4 py-20 sm:px-6 lg:px-10"
    >
      <PosterWallBackdrop testId="profils-poster-wall" />

      <Link
        to="/"
        className="fixed left-4 top-4 z-20 inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/[0.1] px-4 text-xs font-medium text-white/95 shadow-[0_10px_28px_-10px_rgba(0,0,0,0.5)] backdrop-blur-md transition-all hover:border-white/36 hover:bg-white/[0.18] active:scale-[0.97] sm:left-8 sm:top-6"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Accueil</span>
      </Link>

      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: CINEMA_EASE }}
        className={cn("w-full", profiles.length === 0 ? "max-w-[420px]" : "max-w-[780px]")}
      >
        <div
          data-testid="profils-glass-card"
          className="relative overflow-hidden rounded-[28px] border border-white/22 bg-[#111524]/56 p-7 text-center shadow-[0_32px_90px_-18px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl sm:p-10"
        >
          <div className="flex justify-center">
            <Link to="/" aria-label="Nocturia" className="inline-flex rounded-full outline-none">
              <Logo size="md" className="text-white" />
            </Link>
          </div>

          {profiles.length === 0 ? (
            <div className="mt-7">
              <h1 className="font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
                Créer un profil
              </h1>
              <button
                type="button"
                onClick={handleCreate}
                className="mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#f5f0e6] px-6 text-sm font-semibold text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] transition-all hover:bg-white active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                <span>Nouveau profil</span>
              </button>
            </div>
          ) : (
            <>
              <h1 className="mt-6 font-display text-3xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
                {manageMode ? "Modifier les profils" : "Qui regarde ?"}
              </h1>

              <div className="mx-auto mt-8 flex flex-wrap justify-center gap-5 sm:mt-9 sm:gap-7">
                {profiles.map((p, idx) => {
                  const isActive = p.id === activeProfileId;
                  const imgUrl = resolveAvatar(p);
                  const initial = p.name.trim().charAt(0).toUpperCase() || "?";

                  return (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: 12, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.34, delay: idx * 0.05, ease: CINEMA_EASE }}
                      className="group relative flex w-[132px] flex-col items-center sm:w-36"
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
                        aria-label={manageMode ? `Modifier ${p.name}` : `Choisir ${p.name}`}
                        className={cn(
                          "relative isolate aspect-square w-full overflow-hidden rounded-[22px] border bg-white/[0.06] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.75)] transition-all duration-300 ease-out [transform:translateZ(0)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 active:scale-[0.97]",
                          isActive && !manageMode
                            ? "border-[#f5f0e6]/80 ring-2 ring-[#f5f0e6]/40"
                            : "border-white/18 group-hover:-translate-y-1 group-hover:border-white/50",
                        )}
                      >
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.src =
                                "https://cdn.discordapp.com/embed/avatars/0.png";
                            }}
                            className="h-full w-full rounded-[20px] object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                          />
                        ) : p.avatarSource === "discord" ? (
                          <div className="flex h-full w-full items-center justify-center rounded-[20px] bg-discord/25 text-white">
                            <DiscordIcon className="h-11 w-11" />
                          </div>
                        ) : (
                          <div
                            className={cn(
                              "flex h-full w-full items-center justify-center rounded-[20px] font-display text-4xl font-bold text-white",
                              p.accentGradient || DEFAULT_GRADIENT,
                            )}
                          >
                            {initial}
                          </div>
                        )}

                        {manageMode ? (
                          <span className="absolute inset-0 flex items-center justify-center rounded-[20px] bg-[#0b0d14]/55 transition-colors group-hover:bg-[#0b0d14]/42">
                            <span className="grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-black/50 text-white shadow-md">
                              <Pencil className="h-4 w-4" />
                            </span>
                          </span>
                        ) : null}
                      </button>

                      {manageMode && !p.isPrimary ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingId(p.id);
                          }}
                          aria-label={`Supprimer ${p.name}`}
                          className="absolute -right-2 -top-2 z-10 grid h-8 w-8 place-items-center rounded-full border border-rose-400/40 bg-[#18101a]/95 text-rose-300 shadow-lg transition-colors hover:bg-rose-500 hover:text-white active:scale-95"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}

                      <span className="mt-3 w-full truncate text-sm font-semibold text-white/90 transition-colors group-hover:text-white sm:text-[15px]">
                        {p.name}
                      </span>
                    </motion.div>
                  );
                })}

                {canCreate ? (
                  <motion.div
                    initial={{ opacity: 0, y: 12, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      duration: 0.34,
                      delay: profiles.length * 0.05,
                      ease: CINEMA_EASE,
                    }}
                    className="flex w-[132px] flex-col items-center sm:w-36"
                  >
                    <button
                      type="button"
                      onClick={handleCreate}
                      aria-label="Ajouter un profil"
                      className="group flex aspect-square w-full items-center justify-center rounded-[22px] border border-dashed border-white/24 bg-white/[0.05] text-white/80 transition-all duration-300 hover:-translate-y-1 hover:border-white/55 hover:bg-white/[0.11] hover:text-white active:scale-[0.97]"
                    >
                      <Plus className="h-7 w-7 transition-transform duration-300 group-hover:scale-110" />
                    </button>
                    <span className="mt-3 text-sm font-medium text-white/70 sm:text-[15px]">
                      Ajouter
                    </span>
                  </motion.div>
                ) : null}
              </div>

              <div className="mt-9 flex justify-center">
                <button
                  type="button"
                  onClick={() => setManageMode((m) => !m)}
                  aria-pressed={manageMode}
                  className={cn(
                    "inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-xs font-semibold transition-all active:scale-[0.97]",
                    manageMode
                      ? "bg-[#f5f0e6] text-[#111318] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.55)] hover:bg-white"
                      : "border border-white/18 bg-white/[0.08] text-white/90 backdrop-blur-md hover:border-white/35 hover:bg-white/[0.15] hover:text-white",
                  )}
                >
                  {manageMode ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Terminer</span>
                    </>
                  ) : (
                    <>
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Gérer</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </motion.div>

      <ProfileEditor
        open={editorOpen}
        onClose={handleSave}
        profile={editing ? (profiles.find((p) => p.id === editing) ?? undefined) : undefined}
        onSave={handleSave}
      />

      {deletingProfile ? (
        <Dialog open onOpenChange={() => setDeletingId(null)}>
          <DialogContent className="rounded-[26px] border border-white/16 bg-[#111524]/92 p-6 text-center backdrop-blur-2xl sm:max-w-sm">
            <DialogTitle className="font-display text-2xl font-bold text-white">
              Supprimer « {deletingProfile.name} » ?
            </DialogTitle>
            <DialogDescription className="text-sm text-white/68">
              La liste et l&apos;historique de ce profil seront effacés.
            </DialogDescription>
            <DialogFooter className="mt-4 flex-row justify-center gap-2.5 sm:justify-center">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="h-11 flex-1 rounded-full border border-white/16 bg-white/[0.06] px-5 text-sm font-medium text-white/90 transition-colors hover:bg-white/[0.12]"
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
