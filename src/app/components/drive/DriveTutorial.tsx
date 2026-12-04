import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "../ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../ui/sheet";
import { useIsMobile } from "../ui/use-mobile";

export const TUTORIAL_TITLE = "Guarda el archivo en tu carpeta";
const TUTORIAL_TEXT = "Arrastra el archivo desde tus Descargas a tu carpeta de Drive.";

interface DriveTutorialProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  folderUrl: string;
  dismissed: boolean;
  onDismiss(): void;
  /** Botones junto a los que se ancla el popover en escritorio. */
  children: ReactNode;
}

export function FolderLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm transition-all hover:scale-105"
      style={{ background: "rgba(79,119,45,0.85)", color: "white" }}
    >
      {children}
      <ExternalLink size={14} />
    </a>
  );
}

function TutorialBody({ folderUrl, dismissed, onDismiss }: Pick<DriveTutorialProps, "folderUrl" | "dismissed" | "onDismiss">) {
  return (
    <div className="flex flex-col gap-3">
      <img
        src="/drive-tutorial.gif"
        alt="Animación: arrastrar el archivo desde Descargas a la carpeta de Drive"
        className="w-full rounded-lg border"
        style={{ borderColor: "rgba(144,169,85,0.4)" }}
      />
      <FolderLink href={folderUrl}>Abrir mi carpeta</FolderLink>
      <label className="flex items-center gap-2 text-sm" style={{ color: "var(--hunter-green)" }}>
        <input
          type="checkbox"
          checked={dismissed}
          disabled={dismissed}
          onChange={(e) => e.target.checked && onDismiss()}
        />
        No volver a mostrar
      </label>
    </div>
  );
}

/** Mini tutorial: popover junto a los botones en escritorio, panel inferior en celular. */
export default function DriveTutorial({ open, onOpenChange, folderUrl, dismissed, onDismiss, children }: DriveTutorialProps) {
  const isMobile = useIsMobile();
  const body = <TutorialBody folderUrl={folderUrl} dismissed={dismissed} onDismiss={onDismiss} />;

  if (isMobile) {
    return (
      <>
        {children}
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetContent side="bottom" className="px-4 pb-6">
            <SheetHeader className="px-0">
              <SheetTitle style={{ color: "var(--evergreen)" }}>{TUTORIAL_TITLE}</SheetTitle>
              <SheetDescription>{TUTORIAL_TEXT}</SheetDescription>
            </SheetHeader>
            {body}
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <div>{children}</div>
      </PopoverAnchor>
      <PopoverContent className="w-[22rem]" align="start">
        <h4 className="font-semibold mb-1" style={{ color: "var(--evergreen)" }}>
          {TUTORIAL_TITLE}
        </h4>
        <p className="text-sm mb-3" style={{ color: "var(--hunter-green)" }}>
          {TUTORIAL_TEXT}
        </p>
        {body}
      </PopoverContent>
    </Popover>
  );
}
