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
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4">
      <Empty className="relative z-10">
        <EmptyHeader>
          <EmptyTitle className="mask-b-from-20% mask-b-to-80% font-extrabold text-9xl leading-none select-none">
            404
          </EmptyTitle>
          <EmptyDescription className="-mt-8 text-balance text-foreground/80 sm:text-nowrap">
            La page que vous recherchez a peut-être été <br />
            déplacée ou n&apos;existe plus.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button asChild>
              <Link to="/">
                <HomeIcon className="mr-2 size-4" data-icon="inline-start" />
                Retour à l&apos;accueil
              </Link>
            </Button>

            <Button asChild variant="outline">
              <Link to="/catalogue">
                <CompassIcon className="mr-2 size-4" data-icon="inline-start" />
                Explorer
              </Link>
            </Button>
          </div>
        </EmptyContent>
      </Empty>
    </div>
  );
}

export default NotFound;
