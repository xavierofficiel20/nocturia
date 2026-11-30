"use client";

import { useCallback, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import { ProfileMediaPicker } from "@/components/profiles/ProfileMediaPicker";
import { useProfile } from "@/lib/profiles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { NocturiaProfile } from "@/lib/profiles";
import type { PickerResult } from "@/components/profiles/ProfileMediaPicker";

interface Props {
  open: boolean;
  onClose: () => void;
  profile: NocturiaProfile | undefined;
  onSave: () => void;
}

const DEFAULT_AVATAR_GRADIENT = "bg-gradient-to-br from-primary via-chart-4 to-chart-5";
const DEFAULT_BANNER_GRADIENT = "bg-gradient-to-br from-[#16171d] via-primary/25 to-[#16171d]";

export function ProfileEditor({ open, onClose, profile, onSave }: Props) {
  const { createProfile, updateProfile, selectProfile } = useProfile();
  const isCreate = !profile;
  const [draft, setDraft] = useState({
    name: profile?.name ?? "",
    bio: profile?.bio ?? "",
    avatarSource: (profile?.avatarSource ?? "initial") as "discord" | "anilist" | "initial",
    avatarUrl: profile?.avatarUrl ?? null,
    avatarCharacterName: profile?.avatarCharacterName ?? null,
    bannerSource: (profile?.bannerSource ?? "gradient") as "discord" | "anilist" | "gradient",
    bannerUrl: profile?.bannerUrl ?? null,
    bannerAnimeTitle: profile?.bannerAnimeTitle ?? null,
    accentGradient: profile?.accentGradient ?? DEFAULT_AVATAR_GRADIENT,
  });
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [bannerPickerOpen, setBannerPickerOpen] = useState(false);

  const handleAvatarSelect = useCallback((result: PickerResult) => {
    setDraft((d) => ({
      ...d,
      avatarSource: result.avatarSource ?? d.avatarSource,
      avatarUrl: result.avatarUrl ?? d.avatarUrl,
      avatarCharacterName: result.avatarCharacterName ?? d.avatarCharacterName,
      accentGradient: result.accentGradient ?? d.accentGradient,
    }));
  }, []);

  const handleBannerSelect = useCallback((result: PickerResult) => {
    setDraft((d) => ({
      ...d,
      bannerSource: result.bannerSource ?? d.bannerSource,
      bannerUrl: result.bannerUrl ?? d.bannerUrl,
      bannerAnimeTitle: result.bannerAnimeTitle ?? d.bannerAnimeTitle,
      accentGradient: result.accentGradient ?? d.accentGradient,
    }));
  }, []);

  const handleSave = async () => {
    if (isCreate) {
      const newId = await createProfile({
        name: draft.name,
        bio: draft.bio,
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
        name: draft.name,
        bio: draft.bio,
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
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[640px] p-6 sm:p-8 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isCreate ? "Créer ton profil" : "Modifier le profil"}</DialogTitle>
          <DialogDescription>
            {isCreate
              ? "Choisis un pseudo, une photo et une bannière. Ce profil gardera sa propre liste et sa propre progression."
              : "Modifie l'identité et les médias de ce profil."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Pseudo
              </label>
              <Input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                maxLength={30}
                placeholder="ex. Luna"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Bio
              </label>
              <Textarea
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                maxLength={300}
                rows={3}
                className="w-full"
                placeholder="Une petite phrase sur toi…"
              />
            </div>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="glass rounded-2xl p-6 border flex flex-col items-center">
              <h3 className="font-semibold mb-4">Photo de profil</h3>
              <div className="mb-4 relative">
                {draft.avatarSource === "anilist" && draft.avatarUrl ? (
                  <img
                    src={draft.avatarUrl}
                    alt=""
                    className="h-32 w-32 rounded-2xl object-cover border border-line"
                  />
                ) : draft.avatarSource === "discord" ? (
                  <div className="h-32 w-32 rounded-2xl flex items-center justify-center bg-discord/10 border border-line text-discord">
                    <DiscordIcon className="h-14 w-14" />
                  </div>
                ) : (
                  <div
                    className={`h-32 w-32 rounded-2xl flex items-center justify-center border border-line ${draft.accentGradient} text-xs font-extrabold`}
                  >
                    {draft.name.trim().charAt(0).toUpperCase() || "?"}
                  </div>
                )}
              </div>
              <Button
                variant="outline"
                onClick={() => setAvatarPickerOpen(true)}
                className="w-full whitespace-normal text-center px-3 py-2 text-xs sm:text-sm"
              >
                Choisir un avatar
              </Button>
            </div>

            <div className="glass rounded-2xl p-6 border flex flex-col items-center">
              <h3 className="font-semibold mb-4">Bannière de profil</h3>
              <div className="mb-4 w-full h-32 rounded-xl overflow-hidden border border-line bg-surface">
                {draft.bannerSource === "anilist" && draft.bannerUrl ? (
                  <img src={draft.bannerUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full {draft.accentGradient}" />
                )}
              </div>
              <Button
                variant="outline"
                onClick={() => setBannerPickerOpen(true)}
                className="w-full whitespace-normal text-center px-3 py-2 text-xs sm:text-sm"
              >
                Choisir une bannière
              </Button>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button disabled={!draft.name.trim()} onClick={handleSave}>
            {isCreate ? "Créer le profil" : "Enregistrer"}
          </Button>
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
