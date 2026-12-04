import { useNavigate } from "react-router";
import { ArrowLeft, User, Mail, FolderOpen, LogOut, Save } from "lucide-react";
import { useState, useEffect } from "react";
import { logout } from "../lib/authApi";
import { useDrivePreferences } from "../lib/useDrivePreferences";

export default function Profile() {
  const navigate = useNavigate();
  const [userType, setUserType] = useState<string | null>(null);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const { folderUrl, saveFolderUrl } = useDrivePreferences();
  const [driveLink, setDriveLink] = useState("");
  const [saveMessage, setSaveMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const type = localStorage.getItem("userType");
    const name = localStorage.getItem("userName") || "Invitado";
    const email = localStorage.getItem("userEmail") || "";

    setUserType(type);
    setUserName(name);
    setUserEmail(email);
  }, []);

  useEffect(() => {
    setDriveLink(folderUrl ?? "");
  }, [folderUrl]);

  const handleSaveDriveLink = async () => {
    setSaveMessage(null);
    try {
      await saveFolderUrl(driveLink);
      setSaveMessage({ ok: true, text: "Carpeta guardada." });
    } catch (e) {
      setSaveMessage({ ok: false, text: e instanceof Error ? e.message : "No se pudo guardar." });
    }
  };

  const handleLogout = async () => {
    // Borra la cookie de sesión en el servidor; si falla (sin red), igual sale.
    await logout().catch(() => undefined);
    localStorage.clear();
    navigate("/login");
  };

  const isGuest = userType === "guest";

  return (
    <div className="min-h-screen relative">
      {/* Header */}
      <header className="flex items-center gap-6 p-6">
        <button
          onClick={() => navigate("/")}
          className="p-4 rounded-2xl transition-all hover:scale-110 backdrop-blur-md shadow-lg"
          style={{
            background: "rgba(79, 119, 45, 0.7)",
            border: "1px solid rgba(255, 255, 255, 0.3)"
          }}
        >
          <ArrowLeft size={24} color="white" />
        </button>
        <h1
          className="text-5xl"
          style={{
            color: "var(--evergreen)",
            textShadow: "3px 3px 6px rgba(79, 119, 45, 0.2)",
            fontWeight: "700"
          }}
        >
          Perfil
        </h1>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-6 py-12">
        <div
          className="rounded-2xl p-10 backdrop-blur-lg shadow-2xl mb-6"
          style={{
            background: "rgba(255, 255, 255, 0.5)",
            border: "1px solid rgba(255, 255, 255, 0.3)"
          }}
        >
          <div className="flex flex-col items-center mb-10">
            <div
              className="w-28 h-28 rounded-full flex items-center justify-center mb-5 backdrop-blur-md shadow-xl"
              style={{
                background: isGuest ? "rgba(144, 169, 85, 0.8)" : "rgba(79, 119, 45, 0.8)",
                border: "2px solid rgba(255, 255, 255, 0.3)"
              }}
            >
              <User size={56} color="white" />
            </div>
            <h2 className="text-3xl mb-1" style={{ color: "var(--evergreen)", fontWeight: "600" }}>
              {userName}
            </h2>
            {isGuest && (
              <span className="text-sm" style={{ color: "var(--hunter-green)" }}>
                (Cuenta invitado)
              </span>
            )}
          </div>

          <div className="space-y-5">
            {!isGuest && userEmail && (
              <div
                className="flex items-center gap-4 p-5 rounded-xl backdrop-blur-sm shadow-lg"
                style={{
                  background: "rgba(255, 255, 255, 0.6)",
                  border: "1px solid rgba(144, 169, 85, 0.3)"
                }}
              >
                <Mail size={24} style={{ color: "var(--fern)" }} />
                <span style={{ color: "var(--evergreen)" }}>{userEmail}</span>
              </div>
            )}

            {isGuest && (
              <div
                className="p-5 rounded-xl backdrop-blur-sm shadow-lg text-center"
                style={{
                  background: "rgba(255, 255, 255, 0.6)",
                  border: "1px solid rgba(144, 169, 85, 0.3)"
                }}
              >
                <p className="mb-4" style={{ color: "var(--hunter-green)" }}>
                  Crea una cuenta para guardar tu carpeta de Drive.
                </p>
                <button
                  onClick={() => navigate("/login")}
                  className="px-6 py-3 rounded-xl transition-all hover:scale-105 backdrop-blur-lg shadow-lg"
                  style={{
                    background: "rgba(79, 119, 45, 0.85)",
                    border: "1px solid rgba(255, 255, 255, 0.3)",
                    color: "white",
                  }}
                >
                  Crear cuenta
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Drive Link - Only for registered users */}
        {!isGuest && (
          <>
            {/* Drive Link */}
            <div
              className="rounded-2xl p-8 backdrop-blur-lg shadow-2xl mb-6"
              style={{
                background: "rgba(255, 255, 255, 0.5)",
                border: "1px solid rgba(255, 255, 255, 0.3)"
              }}
            >
              <div className="flex items-center gap-3 mb-5">
                <div
                  className="p-3 rounded-xl backdrop-blur-sm"
                  style={{
                    background: "rgba(79, 119, 45, 0.15)",
                    border: "1px solid rgba(79, 119, 45, 0.3)"
                  }}
                >
                  <FolderOpen size={24} style={{ color: "var(--fern)" }} />
                </div>
                <h3 className="text-2xl" style={{ color: "var(--evergreen)", fontWeight: "600" }}>
                  Carpeta de Drive
                </h3>
              </div>

              <p className="mb-4" style={{ color: "var(--hunter-green)" }}>
                Guarda el link de tu carpeta de Google Drive para tenerla a la mano cuando descargues el DOF
              </p>

              <div className="space-y-4">
                <div className="flex gap-3">
                  <div className="flex-1">
                    <input
                      type="url"
                      value={driveLink}
                      onChange={(e) => setDriveLink(e.target.value)}
                      placeholder="https://drive.google.com/drive/folders/..."
                      className="w-full px-5 py-3 rounded-xl transition-all focus:outline-none backdrop-blur-sm shadow-lg"
                      style={{
                        background: "rgba(255, 255, 255, 0.7)",
                        border: "2px solid rgba(144, 169, 85, 0.3)",
                        color: "var(--evergreen)",
                      }}
                      onFocus={(e) => (e.target.style.borderColor = "var(--fern)")}
                      onBlur={(e) => (e.target.style.borderColor = "rgba(144, 169, 85, 0.3)")}
                    />
                  </div>
                  <button
                    onClick={handleSaveDriveLink}
                    className="px-6 py-3 rounded-xl transition-all hover:scale-105 backdrop-blur-lg shadow-lg flex items-center gap-2"
                    style={{
                      background: "rgba(79, 119, 45, 0.85)",
                      border: "1px solid rgba(255, 255, 255, 0.3)",
                      color: "white",
                    }}
                  >
                    <Save size={20} />
                    Guardar
                  </button>
                </div>
                {saveMessage && (
                  <p role="status" className={`text-sm ${saveMessage.ok ? "" : "text-red-600"}`}
                    style={saveMessage.ok ? { color: "var(--fern)" } : undefined}>
                    {saveMessage.text}
                  </p>
                )}
              </div>
            </div>

          </>
        )}

        {/* Logout Button */}
        <button
          onClick={handleLogout}
          className="w-full py-4 rounded-xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl flex items-center justify-center gap-3"
          style={{
            background: "rgba(212, 24, 61, 0.75)",
            border: "1px solid rgba(255, 255, 255, 0.2)",
            color: "white",
            fontSize: "1.125rem"
          }}
        >
          <LogOut size={22} />
          Cerrar sesión
        </button>
      </main>
    </div>
  );
}
