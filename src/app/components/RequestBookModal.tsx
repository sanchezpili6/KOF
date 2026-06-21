import * as Dialog from "@radix-ui/react-dialog";
import { X, Mail } from "lucide-react";
import { useState } from "react";

interface RequestBookModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function RequestBookModal({ isOpen, onClose }: RequestBookModalProps) {
  const [subject, setSubject] = useState("Solicitud de libro");
  const [body, setBody] = useState("");

  const handleSendEmail = () => {
    const mailtoLink = `mailto:sanchezpili6+solicitud@gmail.com?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoLink;
    onClose();
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={onClose}>
      <Dialog.Portal>
        {/* Overlay doubles as the flex centering container */}
        <Dialog.Overlay
          className="fixed inset-0 flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
          style={{ zIndex: 50 }}
        >
          <Dialog.Content
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl p-8 shadow-2xl backdrop-blur-xl"
            style={{
              background: "rgba(255, 255, 255, 0.85)",
              border: "1px solid rgba(255, 255, 255, 0.5)",
            }}
            onPointerDownOutside={(e) => e.preventDefault()}
          >
            <div className="flex justify-between items-start mb-2">
              <Dialog.Title
                className="text-3xl flex items-center gap-3"
                style={{ color: "var(--evergreen)", fontWeight: "700" }}
              >
                <div
                  className="p-3 rounded-xl backdrop-blur-sm"
                  style={{
                    background: "rgba(79, 119, 45, 0.15)",
                    border: "1px solid rgba(79, 119, 45, 0.3)",
                  }}
                >
                  <Mail size={28} style={{ color: "var(--fern)" }} />
                </div>
                Solicitar un libro
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  className="p-3 rounded-xl transition-all hover:scale-110 backdrop-blur-sm shadow-md"
                  style={{ background: "rgba(0, 0, 0, 0.05)", color: "var(--evergreen)" }}
                >
                  <X size={24} />
                </button>
              </Dialog.Close>
            </div>

            <Dialog.Description className="mb-6 text-base" style={{ color: "var(--hunter-green)" }}>
              Envía un correo para solicitar libros que te interesen
            </Dialog.Description>

            <div className="space-y-5">
              <div>
                <label htmlFor="subject" className="block mb-2 text-lg"
                  style={{ color: "var(--evergreen)", fontWeight: "500" }}>
                  Asunto
                </label>
                <input
                  id="subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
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

              <div>
                <label htmlFor="body" className="block mb-2 text-lg"
                  style={{ color: "var(--evergreen)", fontWeight: "500" }}>
                  Mensaje
                </label>
                <textarea
                  id="body"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={"Por favor incluye:\n- Título del libro\n- Autor\n\nSi solicitas varios libros, lista todos con título y autor."}
                  rows={8}
                  className="w-full px-5 py-3 rounded-xl transition-all focus:outline-none resize-none backdrop-blur-sm shadow-lg"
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
                onClick={handleSendEmail}
                className="w-full py-4 rounded-xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl"
                style={{
                  background: "rgba(79, 119, 45, 0.85)",
                  border: "1px solid rgba(255, 255, 255, 0.3)",
                  color: "white",
                  fontSize: "1.125rem",
                }}
              >
                Enviar solicitud
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
