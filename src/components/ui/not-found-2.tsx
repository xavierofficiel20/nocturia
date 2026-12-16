import { Link } from "@tanstack/react-router";
import { CompassIcon, HomeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

export function NotFound() {
  return (
    <div className="relative flex min-h-[78vh] w-full items-center justify-center overflow-hidden px-4 py-12">
      <div className="nx-liquid-glass relative z-10 w-full max-w-xl rounded-[28px] px-6 py-9 sm:px-10 sm:py-11">
        <Empty className="border-none p-0 md:p-0">
          <EmptyHeader className="max-w-lg">
            <p className="font-mono text-[11px] tracking-[0.22em] text-muted-foreground uppercase">
              Nocturia · Page introuvable
            </p>
            <EmptyTitle className="mt-1 mask-b-from-20% mask-b-to-80% font-serif text-8xl font-bold leading-none select-none sm:text-[116px]">
              404
            </EmptyTitle>
            <p className="-mt-3 font-serif text-2xl font-medium text-foreground sm:text-3xl">
              Cette page s&apos;est perdue dans la nuit.
            </p>
            <EmptyDescription className="mt-2 max-w-md text-balance text-muted-foreground">
              Le lien que tu as suivi a peut-être expiré, changé d&apos;adresse ou ne correspond à
              aucun animé du catalogue.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="mt-2 max-w-none">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button asChild className="rounded-full px-6">
                <Link to="/">
                  <HomeIcon className="mr-2 size-4" data-icon="inline-start" />
                  Retour à l&apos;accueil
                </Link>
              </Button>

              <Button
                asChild
                variant="outline"
                className="rounded-full border-white/15 bg-white/[0.04] px-6 hover:bg-white/[0.09]"
              >
                <Link to="/catalogue">
                  <CompassIcon className="mr-2 size-4" data-icon="inline-start" />
                  Parcourir le catalogue
                </Link>
              </Button>
            </div>
          </EmptyContent>
        </Empty>
      </div>
    </div>
  );
}

export default NotFound;
