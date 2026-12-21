import { useNavigate } from "react-router";
import { User, Upload, ExternalLink, Loader2, CheckCircle, AlertCircle, X } from "lucide-react";
import { useState, useRef, DragEvent } from "react";
import RequestBookModal from "./RequestBookModal";
import { convertFile, CoverOptions } from "../lib/portada";
import CoverCard from "./CoverCard";

type FileStatus = "idle" | "converting" | "done" | "error";

interface ConversionResult {
  name: string;
  status: FileStatus;
  epubUrl?: string;
  error?: string;
}


export default function Home() {
  const navigate = useNavigate();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [results, setResults] = useState<ConversionResult[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const [newCover, setNewCover] = useState(false);
  const [pending, setPending] = useState<{ id: string; file: File }[]>([]);
  // Contador local: crypto.randomUUID no existe en http:// (p. ej. el celular en la red local).
  const nextCardId = useRef(0);

  const processFiles = async (files: FileList | File[]) => {
    const pdfs = Array.from(files).filter((f) => f.name.toLowerCase().endsWith(".pdf"));
    if (pdfs.length === 0) return;

    if (newCover) {
      setPending((prev) => [...prev, ...pdfs.map((file) => ({ id: String(nextCardId.current++), file }))]);
      return;
    }

    const initial: ConversionResult[] = pdfs.map((f) => ({ name: f.name, status: "converting" }));
    setResults((prev) => [...initial, ...prev]);

    for (const file of pdfs) await runConversion(file);
  };

  const convertPending = (id: string, file: File, cover: CoverOptions) => {
    setPending((prev) => prev.filter((p) => p.id !== id));
    setResults((prev) => [{ name: file.name, status: "converting" }, ...prev]);
    runConversion(file, cover);
  };

  const runConversion = async (file: File, cover?: CoverOptions) => {
    try {
      const url = await convertFile(file, cover);
      setResults((prev) =>
        prev.map((r) => r.name === file.name && r.status === "converting"
          ? { ...r, status: "done", epubUrl: url }
          : r
        )
      );
      // Auto-download
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name.replace(/\.pdf$/i, ".epub");
      a.click();
    } catch (e: any) {
      setResults((prev) =>
        prev.map((r) => r.name === file.name && r.status === "converting"
          ? { ...r, status: "error", error: e.message }
          : r
        )
      );
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    processFiles(e.dataTransfer.files);
  };

  const dismiss = (name: string) =>
    setResults((prev) => prev.filter((r) => r.name !== name));

  return (
    <div className="min-h-screen relative">
      {/* Header */}
      <header className="relative p-6">
        <div className="text-center py-8">
          <h1
            className="text-7xl mb-2"
            style={{
              color: "var(--evergreen)",
              textShadow: "3px 3px 6px rgba(79, 119, 45, 0.2)",
              fontWeight: "700",
              letterSpacing: "0.05em"
            }}
          >
            KOF
          </h1>
          <p
            className="text-xl mb-4"
            style={{
              color: "var(--hunter-green)",
              fontWeight: "500"
            }}
          >
            Kobo Oficial de la Federación
          </p>
          <div
            className="h-1.5 w-40 mx-auto rounded-full shadow-lg"
            style={{
              background: "linear-gradient(90deg, var(--hunter-green), var(--fern), var(--palm-leaf))"
            }}
          />
        </div>
        <button
          onClick={() => navigate("/profile")}
          className="absolute top-6 right-6 w-12 h-12 rounded-full flex items-center justify-center transition-all hover:scale-110 backdrop-blur-md shadow-lg"
          style={{
            background: "rgba(79, 119, 45, 0.7)",
            border: "1px solid rgba(255, 255, 255, 0.3)"
          }}
        >
          <User size={24} color="white" />
        </button>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 py-12">
        {/* Action Buttons Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-5 mb-12">
          <button
            onClick={() => navigate("/dof")}
            className="p-8 rounded-2xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl"
            style={{
              background: "rgba(49, 87, 44, 0.75)",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              color: "white",
            }}
          >
            <span className="text-lg">DOF</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="p-8 rounded-2xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl"
            style={{
              background: "rgba(49, 87, 44, 0.75)",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              color: "white",
            }}
          >
            <span className="text-lg">Solicitar un libro</span>
          </button>

          <button
            onClick={() => window.open("https://app.thestorygraph.com/browse", "_blank")}
            className="p-8 rounded-2xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl flex items-center justify-center gap-2"
            style={{
              background: "rgba(49, 87, 44, 0.75)",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              color: "white",
            }}
          >
            <span className="text-lg">Descubrir libros</span>
            <ExternalLink size={20} />
          </button>

          <button
            onClick={() => window.open("https://www.kobo.com/mx/es", "_blank")}
            className="p-8 rounded-2xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl flex items-center justify-center gap-2"
            style={{
              background: "rgba(79, 119, 45, 0.75)",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              color: "white",
            }}
          >
            <span className="text-lg">Kobo</span>
            <ExternalLink size={20} />
          </button>

          <button
            onClick={() => window.open("https://www.gandhi.com.mx/novedades-ebook", "_blank")}
            className="p-8 rounded-2xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl md:col-span-2 flex items-center justify-center gap-2"
            style={{
              background: "rgba(79, 119, 45, 0.75)",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              color: "white",
            }}
          >
            <span className="text-lg">Gandhi</span>
            <ExternalLink size={20} />
          </button>
        </div>

        {/* Portada nueva (opcional) */}
        <label
          className="flex items-center gap-2 mb-3 text-sm cursor-pointer select-none w-fit"
          style={{ color: "var(--evergreen)" }}
        >
          <input
            type="checkbox"
            checked={newCover}
            onChange={(e) => setNewCover(e.target.checked)}
            className="w-4 h-4"
            style={{ accentColor: "var(--fern)" }}
          />
          Crear una nueva portada
        </label>

        {/* PDF → ePub Converter */}
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          className="border-2 border-dashed rounded-2xl p-14 text-center transition-all cursor-pointer backdrop-blur-md shadow-xl"
          style={{
            borderColor: isDragging ? "var(--fern)" : "rgba(79, 119, 45, 0.5)",
            background: isDragging ? "rgba(79, 119, 45, 0.1)" : "rgba(255, 255, 255, 0.4)",
          }}
        >
          <div
            className="w-20 h-20 mx-auto mb-6 rounded-full flex items-center justify-center backdrop-blur-sm shadow-lg"
            style={{
              background: "rgba(79, 119, 45, 0.15)",
              border: "2px solid rgba(79, 119, 45, 0.3)"
            }}
          >
            <Upload size={40} style={{ color: "var(--fern)" }} />
          </div>
          <h3 className="mb-3 text-xl" style={{ color: "var(--evergreen)", fontWeight: "600" }}>
            PDF → ePub para Kobo
          </h3>
          <p className="mb-2" style={{ color: "var(--hunter-green)" }}>
            Arrastra tus PDFs aquí o haz clic para seleccionar
          </p>
          <p className="text-sm" style={{ color: "var(--palm-leaf)" }}>
            Convertido con PyMuPDF
          </p>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) processFiles(e.target.files);
              e.target.value = ""; // permite volver a elegir el mismo archivo
            }}
          />
        </div>

        {/* Portadas por armar */}
        {pending.length > 0 && (
          <div className="mt-4 space-y-3">
            {pending.map((p) => (
              <CoverCard
                key={p.id}
                fileName={p.file.name}
                onConvert={(cover) => convertPending(p.id, p.file, cover)}
                onDiscard={() => setPending((prev) => prev.filter((x) => x.id !== p.id))}
              />
            ))}
          </div>
        )}

        {/* Conversion Results */}
        {results.length > 0 && (
          <div className="mt-4 space-y-3">
            {results.map((r) => (
              <div
                key={r.name + r.status}
                className="flex items-center gap-4 px-5 py-4 rounded-xl backdrop-blur-sm"
                style={{ background: "rgba(255,255,255,0.5)", border: "1px solid rgba(144,169,85,0.3)" }}
              >
                <div className="flex-shrink-0">
                  {r.status === "converting" && <Loader2 size={20} className="animate-spin" style={{ color: "var(--fern)" }} />}
                  {r.status === "done"       && <CheckCircle size={20} style={{ color: "var(--fern)" }} />}
                  {r.status === "error"      && <AlertCircle size={20} style={{ color: "#d4183d" }} />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: "var(--evergreen)" }}>
                    {r.name.replace(/\.pdf$/i, ".epub")}
                  </p>
                  {r.status === "converting" && (
                    <p className="text-xs" style={{ color: "var(--hunter-green)" }}>Convirtiendo…</p>
                  )}
                  {r.status === "done" && (
                    <p className="text-xs" style={{ color: "var(--fern)" }}>Descargado</p>
                  )}
                  {r.status === "error" && (
                    <p className="text-xs" style={{ color: "#d4183d" }}>{r.error}</p>
                  )}
                </div>
                {r.status === "done" && r.epubUrl && (
                  <a
                    href={r.epubUrl}
                    download={r.name.replace(/\.pdf$/i, ".epub")}
                    onClick={(e) => e.stopPropagation()}
                    className="text-xs px-3 py-1 rounded-lg flex-shrink-0"
                    style={{ background: "rgba(79,119,45,0.15)", color: "var(--fern)" }}
                  >
                    Descargar
                  </a>
                )}
                <button
                  onClick={(e) => { e.stopPropagation(); dismiss(r.name); }}
                  className="flex-shrink-0 p-1 rounded-lg transition-colors"
                  style={{ color: "var(--hunter-green)" }}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </main>

      <RequestBookModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
}
