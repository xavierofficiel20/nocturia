"use client";

import { useCallback, useEffect, useState } from "react";
import { Camera, Image as ImageIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { ProfileMediaPicker, type PickerResult } from "@/components/profiles/ProfileMediaPicker";
import { useProfile, type NocturiaProfile } from "@/lib/profiles";
import { useAuth } from "@/lib/auth";
import { buildDiscordAvatarUrl } from "@/lib/discord-avatar";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  profile: NocturiaProfile | undefined;
  onSave: () => void;
}

const DEFAULT_AVATAR_GRADIENT = "bg-gradient-to-br from-primary via-purple-600 to-indigo-900";

function buildDraft(profile: NocturiaProfile | undefined) {
  return {
    name: profile?.name ?? "",
    bio: profile?.bio ?? "",
    avatarSource: (profile?.avatarSource ?? "initial") as "discord" | "anilist" | "initial",
    avatarUrl: profile?.avatarUrl ?? null,
    avatarCharacterName: profile?.avatarCharacterName ?? null,
    bannerSource: (profile?.bannerSource ?? "gradient") as "discord" | "anilist" | "gradient",
    bannerUrl: profile?.bannerUrl ?? null,
    bannerAnimeTitle: profile?.bannerAnimeTitle ?? null,
    accentGradient: profile?.accentGradient ?? DEFAULT_AVATAR_GRADIENT,
  };
}

export function ProfileEditor({ open, onClose, profile, onSave }: Props) {
  const { createProfile, updateProfile, selectProfile } = useProfile();
  const { user } = useAuth();
  const isCreate = !profile;
  const [draft, setDraft] = useState(() => buildDraft(profile));
  const [saving, setSaving] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [bannerPickerOpen, setBannerPickerOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(buildDraft(profile));
    }
  }, [open, profile]);

  const handleAvatarSelect = useCallback((result: PickerResult) => {
    setDraft((d) => ({
      ...d,
      avatarSource: result.avatarSource ?? d.avatarSource,
      avatarUrl: result.avatarUrl !== undefined ? result.avatarUrl : d.avatarUrl,
      avatarCharacterName:
        result.avatarCharacterName !== undefined
          ? result.avatarCharacterName
          : d.avatarCharacterName,
      accentGradient: result.accentGradient ?? d.accentGradient,
    }));
  }, []);

  const handleBannerSelect = useCallback((result: PickerResult) => {
    setDraft((d) => ({
      ...d,
      bannerSource: result.bannerSource ?? d.bannerSource,
      bannerUrl: result.bannerUrl !== undefined ? result.bannerUrl : d.bannerUrl,
      bannerAnimeTitle:
        result.bannerAnimeTitle !== undefined ? result.bannerAnimeTitle : d.bannerAnimeTitle,
      accentGradient: result.accentGradient ?? d.accentGradient,
    }));
  }, []);

  const handleSave = async () => {
    if (!draft.name.trim() || saving) return;
    setSaving(true);
    try {
      if (isCreate) {
        const newId = await createProfile({
          name: draft.name.trim(),
          bio: draft.bio.trim(),
          avatarSource: draft.avatarSource,
          avatarUrl: draft.avatarUrl,
          avatarCharacterName: draft.avatarCharacterName,
          bannerSource: draft.bannerSource,
          bannerUrl: draft.bannerUrl,
          bannerAnimeTitle: draft.bannerAnimeTitle,
          accentGradient: draft.accentGradient,
        });
        if (newId) selectProfile(newId);
      } else if (profile) {
        await updateProfile(profile.id, {
          name: draft.name.trim(),
          bio: draft.bio.trim(),
          avatarSource: draft.avatarSource,
          avatarUrl: draft.avatarUrl,
          avatarCharacterName: draft.avatarCharacterName,
          bannerSource: draft.bannerSource,
          bannerUrl: draft.bannerUrl,
          bannerAnimeTitle: draft.bannerAnimeTitle,
          accentGradient: draft.accentGradient,
        });
      }
      onSave();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const previewAvatar =
    draft.avatarSource === "anilist"
      ? draft.avatarUrl
      : draft.avatarSource === "discord"
        ? (buildDiscordAvatarUrl(user?.discordId, draft.avatarUrl ?? user?.avatar, 256) ??
          user?.discordAvatarUrl ??
          null)
        : null;
  const previewBanner = draft.bannerSource === "anilist" ? draft.bannerUrl : null;
  const initial = draft.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border border-white/[0.1] bg-[#0e0e14]/95 p-6 backdrop-blur-2xl sm:max-w-[580px] sm:p-7">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-medium tracking-tight text-foreground">
            {isCreate ? "Créer un profil" : "Modifier le profil"}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {isCreate
              ? "Choisis un pseudo, une photo et une bannière. Ce profil aura sa propre liste."
              : "Personnalise l'identité, l'avatar et la bannière de ce profil."}
          </DialogDescription>
        </DialogHeader>

        {/* Aperçu en direct de la carte profil */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-background/70">
          <div className="relative h-28 w-full">
            {previewBanner ? (
              <img
                src={previewBanner}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                className={cn(
                  "h-full w-full",
                  draft.bannerSource === "gradient" && draft.accentGradient
                    ? draft.accentGradient
                    : "bg-gradient-to-br from-[#16171d] via-primary/25 to-[#0d0d13]",
                )}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-transparent to-black/20" />
            <button
              type="button"
              onClick={() => setBannerPickerOpen(true)}
              className="absolute right-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-3 text-[11px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/75"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Bannière</span>
            </button>
          </div>

          <div className="relative -mt-10 flex items-end gap-4 px-4 pb-4">
            <button
              type="button"
              onClick={() => setAvatarPickerOpen(true)}
              aria-label="Choisir un avatar"
              className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-surface ring-4 ring-background shadow-xl"
            >
              {previewAvatar ? (
                <img
                  src={previewAvatar}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : draft.avatarSource === "discord" ? (
                <div className="flex h-full w-full items-center justify-center bg-discord/20 text-discord">
                  <DiscordIcon className="h-9 w-9" />
                </div>
              ) : (
                <div
                  className={cn(
                    "flex h-full w-full items-center justify-center font-serif text-3xl font-medium text-white",
                    draft.accentGradient,
                  )}
                >
                  {initial}
                </div>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-4 w-4 text-white" />
              </span>
            </button>

            <div className="min-w-0 pb-0.5">
              <p className="truncate font-serif text-xl font-medium text-foreground">
                {draft.name.trim() || "Nouveau profil"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {draft.bio.trim() || "Aucune bio pour l'instant"}
              </p>
            </div>
          </div>
        </div>

        {/* Champs d'édition */}
        <div className="space-y-4">
          <label className="block space-y-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              Pseudo
            </span>
            <input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              maxLength={30}
              placeholder="ex. Luna"
              className="h-12 w-full rounded-2xl border border-white/[0.1] bg-background/70 px-4 text-sm text-foreground outline-hidden transition-colors focus:border-primary"
            />
          </label>

          <label className="block space-y-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              Bio (optionnel)
            </span>
            <textarea
              value={draft.bio}
              onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              maxLength={300}
              rows={2}
              placeholder="Une petite phrase sur toi ou tes genres préférés…"
              className="w-full resize-none rounded-2xl border border-white/[0.1] bg-background/70 px-4 py-3 text-sm text-foreground outline-hidden transition-colors focus:border-primary"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setAvatarPickerOpen(true)}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:bg-primary/14"
            >
              <Camera className="h-3.5 w-3.5 text-primary" />
              <span>Choisir un avatar</span>
            </button>
            <button
              type="button"
              onClick={() => setBannerPickerOpen(true)}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/45 hover:bg-primary/14"
            >
              <ImageIcon className="h-3.5 w-3.5 text-primary" />
              <span>Choisir une bannière</span>
            </button>
          </div>
        </div>

        <DialogFooter className="mt-2 flex-row gap-2.5 sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-full border border-white/[0.12] bg-white/[0.04] px-5 text-sm font-medium text-foreground transition-colors hover:bg-white/[0.09] sm:flex-initial"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={!draft.name.trim() || saving}
            onClick={() => void handleSave()}
            className="nx-gradient-btn h-11 flex-1 rounded-full px-6 text-sm font-semibold disabled:opacity-40 sm:flex-initial"
          >
            {saving ? "Enregistrement…" : isCreate ? "Créer le profil" : "Enregistrer"}
          </button>
        </DialogFooter>
      </DialogContent>

      <ProfileMediaPicker
        open={avatarPickerOpen}
        onClose={() => setAvatarPickerOpen(false)}
        mode="avatar"
        onSelect={handleAvatarSelect}
        current={{
          avatarSource: draft.avatarSource,
          avatarUrl: draft.avatarUrl,
          avatarCharacterName: draft.avatarCharacterName ?? null,
          accentGradient: draft.accentGradient,
        }}
      />
      <ProfileMediaPicker
        open={bannerPickerOpen}
        onClose={() => setBannerPickerOpen(false)}
        mode="banner"
        onSelect={handleBannerSelect}
        current={{
          bannerSource: draft.bannerSource,
          bannerUrl: draft.bannerUrl,
          bannerAnimeTitle: draft.bannerAnimeTitle ?? null,
          accentGradient: draft.accentGradient,
        }}
      />
    </Dialog>
  );
}
