import { useCallback, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { DiscordIcon } from "@/components/nocturia/DiscordIcon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProfileEditor } from "@/components/profiles/ProfileEditor";
import { useProfile } from "@/lib/profiles";
import { Button } from "@/components/ui/button";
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

const GRADIENTS = [
  "bg-gradient-to-br from-primary via-chart-4 to-chart-5",
  "bg-gradient-to-br from-chart-5 to-chart-4",
  "bg-gradient-to-br from-destructive to-chart-3",
  "bg-gradient-to-br from-chart-2 to-chart-5",
  "bg-gradient-to-tr from-chart-3 to-primary",
  "bg-gradient-to-br from-chart-4 to-chart-2",
];

function Profils() {
  const {
    profiles,
    activeProfileId,
    canCreate,
    freeSlots,
    createProfile,
    updateProfile,
    deleteProfile,
    selectProfile,
  } = useProfile();
  const navigate = useNavigate();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deletingConfirm, setDeletingConfirm] = useState<string | null>(null);

  const handleCreate = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const handleEdit = (id: string) => {
    setEditing(id);
    setEditorOpen(true);
  };

  const handleDelete = (id: string) => {
    setDeleting(id);
    setDeletingConfirm(id);
  };

  const handleDeleteConfirm = () => {
    if (deletingConfirm) deleteProfile(deletingConfirm);
    setDeleting(null);
    setDeletingConfirm(null);
  };

  const handleDeleteCancel = () => {
    setDeleting(null);
    setDeletingConfirm(null);
  };

  const handleSave = () => {
    setEditorOpen(false);
    setEditing(null);
  };

  const avatarFor = (profile: {
    avatarSource: string;
    avatarUrl: string | null;
    name: string;
    accentGradient: string;
  }) => {
    if (profile.avatarSource === "anilist" && profile.avatarUrl) {
      return (
        <img src={profile.avatarUrl} alt={profile.name} className="h-full w-full object-cover" />
      );
    }
    if (profile.avatarSource === "discord") {
      return (
        <div className="h-full w-full flex items-center justify-center bg-discord/20 text-discord">
          <DiscordIcon className="h-8 w-8" />
        </div>
      );
    }
    return (
      <div
        className={`h-full w-full flex items-center justify-center text-xs font-extrabold text-foreground ${profile.accentGradient || GRADIENTS[0]}`}
      >
        {profile.name.trim().charAt(0).toUpperCase()}
      </div>
    );
  };

  return (
    <div className="relative isolate flex min-h-screen flex-col items-center overflow-hidden px-5 py-16 text-center">
      <div className="absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-1/3 h-96 w-[48rem] -translate-x-1/2 rounded-full bg-primary/15 blur-[140px]" />
      </div>

      {profiles.length === 0 ? (
        <>
          <Link to="/">
            <span className="mb-6 inline-block" />
          </Link>
          <div className="glass rounded-2xl p-8 md:p-12 text-center shadow-2xl max-w-md w-full">
            <h1 className="text-3xl font-extrabold tracking-tight">Aucun profil pour le moment</h1>
            <p className="mt-3 text-muted-foreground">
              Crée ton premier profil pour démarrer. Chaque profil garde sa propre liste, ses
              favoris et sa progression.
            </p>
            <div className="mt-8">
              <Button onClick={handleCreate} className="w-full">
                <Plus className="h-4 w-4 mr-2" /> Créer mon profil
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <Link to="/">
            <span className="mb-10 inline-block" />
          </Link>
          <h1 className="mt-10 text-5xl font-extrabold tracking-tight sm:text-7xl">
            Qui regarde ?
          </h1>
          <p className="mt-4 max-w-md text-muted-foreground sm:text-lg">
            Chaque profil garde sa propre liste, ses favoris et sa progression.
          </p>

          <div className="mt-14 flex flex-wrap justify-center gap-6 sm:gap-10">
            {profiles.map((p) => {
              const isActive = p.id === activeProfileId;
              return (
                <div
                  key={p.id}
                  className="flex w-36 flex-col items-center sm:w-44 animate-in fade-in zoom-in-95"
                >
                  <button
                    onClick={() => {
                      selectProfile(p.id);
                      navigate({ to: "/" });
                    }}
                    aria-label={`Continuer en tant que ${p.name}`}
                    className="relative grid aspect-square w-full place-items-center rounded-3xl text-6xl font-extrabold text-foreground shadow-2xl transition duration-300 hover:-translate-y-1 hover:ring-4 hover:ring-ring"
                  >
                    <div className="absolute inset-0 rounded-3xl overflow-hidden">
                      {avatarFor(p)}
                    </div>
                  </button>
                  <p className="mt-4 text-lg font-bold truncate w-full">{p.name}</p>
                  {p.isPrimary ? (
                    <span className="mt-2 rounded-full border border-ring bg-primary/20 px-3 py-0.5 text-xs font-bold">
                      Principal
                    </span>
                  ) : null}
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleEdit(p.id);
                      }}
                      aria-label={`Modifier ${p.name}`}
                      className="glass grid h-10 w-10 place-items-center rounded-full transition hover:border-ring"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleDelete(p.id);
                      }}
                      disabled={p.isPrimary}
                      aria-label={`Supprimer ${p.name}`}
                      className={cn(
                        "glass grid h-10 w-10 place-items-center rounded-full transition hover:border-ring disabled:opacity-40",
                        deleting === p.id ? "bg-accent" : "",
                      )}
                    >
                      {deleting === p.id ? (
                        <Trash2 className="h-4 w-4" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                    {deleting === p.id && (
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" onClick={handleDeleteConfirm} className="px-2">
                          Supprimer
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleDeleteCancel}
                          className="px-2"
                        >
                          Annuler
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {canCreate ? (
              <div className="flex w-36 flex-col items-center sm:w-44">
                <button
                  onClick={handleCreate}
                  className="grid aspect-square w-full place-items-center rounded-3xl border border-dashed border-foreground/20 bg-surface/60 transition hover:border-ring"
                >
                  <span className="flex flex-col items-center gap-3 font-bold">
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-accent">
                      <Plus className="h-6 w-6" />
                    </span>
                    Nouveau profil
                  </span>
                </button>
                <p className="mt-4 text-sm text-muted-foreground whitespace-nowrap">
                  {freeSlots} emplacement{freeSlots > 1 ? "s" : ""} libre{freeSlots > 1 ? "s" : ""}{" "}
                  sur 4
                </p>
              </div>
            ) : null}
          </div>

          <p className="mt-20 max-w-lg text-sm text-muted-foreground">
            Tes profils, ta liste et ta reprise de lecture sont synchronisés via ton compte Discord,
            sur tous tes appareils.
          </p>
          <a
            href="https://discord.gg/B2umQkPBFS"
            target="_blank"
            rel="noopener noreferrer"
            className="glass mt-5 inline-flex items-center gap-2.5 rounded-full px-7 py-3.5 text-sm font-bold transition hover:border-ring"
          >
            <DiscordIcon className="h-5 w-5 text-discord" /> Rejoindre le serveur Nocturia
          </a>
        </>
      )}

      <ProfileEditor
        open={editorOpen}
        onClose={handleSave}
        profile={editing ? (profiles.find((p) => p.id === editing) ?? undefined) : undefined}
        onSave={handleSave}
      />

      {deletingConfirm ? (
        <Dialog open onOpenChange={handleDeleteCancel}>
          <DialogContent className="sm:max-w-sm p-6 text-center">
            <DialogTitle>Supprimer ce profil ?</DialogTitle>
            <DialogDescription>
              Cette action est irréversible : la liste et la progression de ce profil seront
              perdues.
            </DialogDescription>
            <DialogFooter>
              <Button variant="outline" onClick={handleDeleteCancel}>
                Annuler
              </Button>
              <Button onClick={handleDeleteConfirm}>Supprimer</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
