import { useCallback, useEffect, useState } from "react";
import { me, updatePreferences } from "./authApi";

export type DrivePrefsStatus = "guest" | "loading" | "ready" | "error";

export interface DrivePreferences {
  status: DrivePrefsStatus;
  folderUrl: string | null;
  tutorialDismissed: boolean;
  saveFolderUrl(url: string): Promise<void>;
  dismissTutorial(): Promise<void>;
}

/** Carpeta de Drive y preferencia del tutorial del usuario, guardadas en el servidor. */
export function useDrivePreferences(): DrivePreferences {
  const isRegistered = localStorage.getItem("userType") === "registered";
  const [status, setStatus] = useState<DrivePrefsStatus>(isRegistered ? "loading" : "guest");
  const [folderUrl, setFolderUrl] = useState<string | null>(null);
  const [tutorialDismissed, setTutorialDismissed] = useState(false);

  useEffect(() => {
    if (!isRegistered) return;
    let active = true;
    me()
      .then((user) => {
        if (!active) return;
        setFolderUrl(user.drive_folder_url);
        setTutorialDismissed(user.drive_tutorial_dismissed);
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [isRegistered]);

  const saveFolderUrl = useCallback(async (url: string) => {
    const user = await updatePreferences({ drive_folder_url: url });
    setFolderUrl(user.drive_folder_url);
  }, []);

  const dismissTutorial = useCallback(async () => {
    setTutorialDismissed(true);
    try {
      await updatePreferences({ drive_tutorial_dismissed: true });
    } catch {
      setTutorialDismissed(false);
    }
  }, []);

  return { status, folderUrl, tutorialDismissed, saveFolderUrl, dismissTutorial };
}
