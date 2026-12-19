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
import { buildDiscordAvatarUrl, buildDiscordBannerUrl } from "@/lib/discord-avatar";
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

  const pickerOpen = avatarPickerOpen || bannerPickerOpen;

  useEffect(() => {
    if (open) {
      setDraft(buildDraft(profile));
      setAvatarPickerOpen(false);
      setBannerPickerOpen(false);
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

  const discordId = user?.discordId ?? user?.id ?? null;
  const previewAvatar =
    draft.avatarSource === "anilist"
      ? draft.avatarUrl
      : draft.avatarSource === "discord"
        ? (user?.discordAvatarUrl ??
          buildDiscordAvatarUrl(discordId, draft.avatarUrl ?? user?.avatar, 256))
        : null;
  const previewBanner =
    draft.bannerSource === "anilist"
      ? draft.bannerUrl
      : draft.bannerSource === "discord"
        ? (draft.bannerUrl ??
          user?.discordBannerUrl ??
          buildDiscordBannerUrl(discordId, user?.banner, 1024))
        : null;
  const initial = draft.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <>
      <Dialog
        open={open}
        modal={!pickerOpen}
        onOpenChange={(next) => {
          if (!next && !pickerOpen) onClose();
        }}
      >
        <DialogContent
          onInteractOutside={(e) => {
            if (pickerOpen) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (pickerOpen) e.preventDefault();
          }}
          className="max-h-[90vh] overflow-y-auto rounded-[28px] border border-white/18 bg-[#111524]/86 p-6 shadow-[0_32px_90px_-18px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-2xl sm:max-w-[540px] sm:p-7"
        >
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-bold tracking-[-0.025em] text-white">
              {isCreate ? "Nouveau profil" : "Modifier le profil"}
            </DialogTitle>
            <DialogDescription className="text-xs text-white/62">
              {isCreate
                ? "Choisis un pseudo, un avatar et une bannière."
                : "Personnalise ce profil."}
            </DialogDescription>
          </DialogHeader>

          {/* Aperçu en direct */}
          <div className="overflow-hidden rounded-[22px] border border-white/12 bg-white/[0.04]">
            <div className="relative h-28 w-full overflow-hidden">
              {previewBanner ? (
                <img
                  src={previewBanner}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : draft.bannerSource === "discord" ? (
                <div
                  className="h-full w-full bg-gradient-to-br from-[#5865F2]/85 via-[#4752C4]/70 to-[#1a1c36]"
                  style={
                    user?.discordBannerColor ? { background: user.discordBannerColor } : undefined
                  }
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
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
              <button
                type="button"
                onClick={() => setBannerPickerOpen(true)}
                className="absolute right-3 top-3 inline-flex h-8 items-center gap-1.5 rounded-full border border-white/22 bg-black/50 px-3 text-[11px] font-medium text-white/95 backdrop-blur-md transition-colors hover:bg-black/70"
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
                className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-[20px] border-2 border-white/25 bg-[#111524] shadow-xl [transform:translateZ(0)]"
              >
                {previewAvatar ? (
                  <img
                    src={previewAvatar}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : draft.avatarSource === "discord" ? (
                  <div className="flex h-full w-full items-center justify-center bg-discord/25 text-white">
                    <DiscordIcon className="h-9 w-9" />
                  </div>
                ) : (
                  <div
                    className={cn(
                      "flex h-full w-full items-center justify-center font-display text-3xl font-bold text-white",
                      draft.accentGradient,
                    )}
                  >
                    {initial}
                  </div>
                )}
                <span className="absolute inset-0 flex items-center justify-center rounded-[18px] bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                  <Camera className="h-4 w-4 text-white" />
                </span>
              </button>

              <div className="min-w-0 pb-0.5">
                <p className="truncate font-display text-xl font-bold text-white">
                  {draft.name.trim() || "Nouveau profil"}
                </p>
                <p className="truncate text-xs text-white/60">{draft.bio.trim() || "Aucune bio"}</p>
              </div>
            </div>
          </div>

          {/* Champs d'édition */}
          <div className="space-y-4">
            <label className="block space-y-2">
              <span className="block text-xs font-medium text-white/75">Pseudo</span>
              <input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                maxLength={30}
                placeholder="ex. Luna"
                className="h-11 w-full rounded-2xl border border-white/14 bg-[#0c0f18]/70 px-4 text-sm text-white outline-hidden transition-colors placeholder:text-white/40 focus:border-white/38"
              />
            </label>

            <label className="block space-y-2">
              <span className="block text-xs font-medium text-white/75">Bio (optionnel)</span>
              <textarea
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                maxLength={300}
                rows={2}
                placeholder="Quelques mots sur tes goûts d'animés…"
                className="w-full resize-none rounded-2xl border border-white/14 bg-[#0c0f18]/70 px-4 py-3 text-sm text-white outline-hidden transition-colors placeholder:text-white/40 focus:border-white/38"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setAvatarPickerOpen(true)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/16 bg-white/[0.06] px-4 text-xs font-medium text-white/90 transition-colors hover:border-white/32 hover:bg-white/[0.12]"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Avatar</span>
              </button>
              <button
                type="button"
                onClick={() => setBannerPickerOpen(true)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/16 bg-white/[0.06] px-4 text-xs font-medium text-white/90 transition-colors hover:border-white/32 hover:bg-white/[0.12]"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Bannière</span>
              </button>
            </div>
          </div>

          <DialogFooter className="mt-2 flex-row gap-2.5 sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-full border border-white/16 bg-white/[0.06] px-5 text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.12] sm:flex-initial"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={!draft.name.trim() || saving}
              onClick={() => void handleSave()}
              className="h-11 flex-1 rounded-full bg-[#f5f0e6] px-6 text-xs font-semibold text-[#111318] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.55)] transition-all hover:bg-white disabled:opacity-40 sm:flex-initial"
            >
              {saving ? "Enregistrement…" : isCreate ? "Créer le profil" : "Enregistrer"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
    </>
  );
}
