import { useNavigate } from "react-router";
import { ArrowLeft, FileText, FolderOpen, TrendingUp, StickyNote, X, Download, Loader2 } from "lucide-react";
import { useState } from "react";
import DriveFolderAccess from "./drive/DriveFolderAccess";

const API = "/api";

type View = "menu" | "diarios" | "indicadores" | "notas" | "documentos";

function inputToDOF(val: string) {
  const [yyyy, mm, dd] = val.split("-");
  return `${dd}-${mm}-${yyyy}`;
}

function todayInput() {
  return new Date().toISOString().split("T")[0];
}

// ─── Diarios View ─────────────────────────────────────────────────────────────
function DiariosView() {
  const [fecha, setFecha] = useState(todayInput());
  const [data, setData] = useState<any>(null);
  const [downloaded, setDownloaded] = useState<Record<string, boolean>>({});
  const markDownloaded = (label: string) => setDownloaded((d) => ({ ...d, [label]: true }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const buscar = async () => {
    setLoading(true);
    setError("");
    setData(null);
    try {
      const res = await fetch(`${API}/diarios/porFecha/${inputToDOF(fecha)}`);
      const json = await res.json();
      if (json.messageCode !== 200) throw new Error(json.response || "Sin datos");
      setData(json);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const renderEdicion = (label: string, secciones: any[]) => {
    if (!secciones || secciones.length === 0) return null;
    const cod = secciones[0]?.codDiario;
    return (
      <div
        key={label}
        className="rounded-xl p-5 mb-4"
        style={{ background: "rgba(255,255,255,0.5)", border: "1px solid rgba(144,169,85,0.3)" }}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-semibold" style={{ color: "var(--evergreen)" }}>
            {label} — <span className="text-sm font-normal">Diario #{cod}</span>
          </h3>
          {cod && (
            <div className="flex gap-2">
              <a
                href={`${API}/documentos/pdf/${cod}`}
                target="_blank"
                onClick={() => markDownloaded(label)}
                className="flex items-center gap-1 px-3 py-2 rounded-xl transition-all hover:scale-105 text-sm"
                style={{ background: "rgba(79,119,45,0.85)", color: "white" }}
              >
                <Download size={14} />
                PDF
              </a>
              <a
                href={`${API}/documentos/epub/${cod}`}
                target="_blank"
                onClick={() => markDownloaded(label)}
                className="flex items-center gap-1 px-3 py-2 rounded-xl transition-all hover:scale-105 text-sm"
                style={{ background: "rgba(49,87,44,0.85)", color: "white" }}
              >
                <Download size={14} />
                ePub
              </a>
            </div>
          )}
        </div>
        {downloaded[label] && (
          <div className="mb-3">
            <DriveFolderAccess />
          </div>
        )}
        <div className="grid grid-cols-3 gap-2">
          {secciones.map((s: any) => (
            <div
              key={s.orden}
              className="px-3 py-2 rounded-lg text-sm text-center"
              style={{ background: "rgba(144,169,85,0.2)", color: "var(--hunter-green)" }}
            >
              {s.codSeccion} · {s.paginaMax}pp
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="flex gap-3 mb-6">
        <input
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className="flex-1 px-4 py-3 rounded-xl focus:outline-none "
          style={{ background: "rgba(255,255,255,0.7)", border: "2px solid rgba(144,169,85,0.3)", color: "var(--evergreen)" }}
        />
        <button
          onClick={buscar}
          disabled={loading}
          className="px-6 py-3 rounded-xl transition-all hover:scale-105 flex items-center gap-2"
          style={{ background: "rgba(79,119,45,0.85)", color: "white" }}
        >
          {loading ? <Loader2 size={18} className="animate-spin" /> : <FileText size={18} />}
          Buscar
        </button>
      </div>
      {error && <p className="text-red-500 mb-4 text-sm">{error}</p>}
      {data && (
        <div>
          {renderEdicion("Matutina", data.Matutina)}
          {renderEdicion("Vespertina", data.Vespertina)}
          {renderEdicion("Extraordinaria", data.Extraordinaria)}
        </div>
      )}
    </div>
  );
}

// ─── Indicadores View ─────────────────────────────────────────────────────────
function IndicadoresView() {
  const [fecha, setFecha] = useState(todayInput());
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const buscar = async () => {
    setLoading(true);
    setError("");
    setData([]);
    try {
      const res = await fetch(`${API}/indicadores/fecha/${inputToDOF(fecha)}`);
      const json = await res.json();
      if (json.messageCode !== 200) throw new Error(json.response || "Sin datos");
      setData(json.ListaIndicadores || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="flex gap-3 mb-6">
        <input
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className="flex-1 px-4 py-3 rounded-xl focus:outline-none "
          style={{ background: "rgba(255,255,255,0.7)", border: "2px solid rgba(144,169,85,0.3)", color: "var(--evergreen)" }}
        />
        <button
          onClick={buscar}
          disabled={loading}
          className="px-6 py-3 rounded-xl transition-all hover:scale-105 flex items-center gap-2"
          style={{ background: "rgba(79,119,45,0.85)", color: "white" }}
        >
          {loading ? <Loader2 size={18} className="animate-spin" /> : <TrendingUp size={18} />}
          Buscar
        </button>
      </div>
      {error && <p className="text-red-500 mb-4 text-sm">{error}</p>}
      {data.length > 0 && (
        <div className="overflow-hidden rounded-xl" style={{ border: "1px solid rgba(144,169,85,0.3)" }}>
          <table className="w-full text-sm">
            <thead style={{ background: "rgba(79,119,45,0.15)" }}>
              <tr>
                {["Indicador", "Tipo", "Fecha", "Valor"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left" style={{ color: "var(--evergreen)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((ind: any, i: number) => (
                <tr key={ind.codIndicador} style={{ background: i % 2 === 0 ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.2)" }}>
                  <td className="px-4 py-3" style={{ color: "var(--hunter-green)" }}>{ind.codIndicador}</td>
                  <td className="px-4 py-3" style={{ color: "var(--hunter-green)" }}>{ind.codTipoIndicador}</td>
                  <td className="px-4 py-3" style={{ color: "var(--hunter-green)" }}>{ind.fecha}</td>
                  <td className="px-4 py-3 font-semibold text-right" style={{ color: "var(--evergreen)" }}>{ind.valor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Notas View ───────────────────────────────────────────────────────────────
function NotasView() {
  const [fecha, setFecha] = useState(todayInput());
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [noteLoading, setNoteLoading] = useState(false);
  const [docDownloaded, setDocDownloaded] = useState(false);

  const buscar = async () => {
    setLoading(true);
    setError("");
    setData(null);
    setSelected(null);
    try {
      const res = await fetch(`${API}/notas/fecha/${inputToDOF(fecha)}`);
      const json = await res.json();
      if (json.messageCode !== 200) throw new Error(json.response || "Sin datos");
      setData(json);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const verNota = async (codNota: number) => {
    setNoteLoading(true);
    setDocDownloaded(false);
    try {
      const res = await fetch(`${API}/notas/nota/${codNota}`);
      const json = await res.json();
      setSelected(json.Nota || null);
    } catch {
      setSelected(null);
    } finally {
      setNoteLoading(false);
    }
  };

  const allNotas = [
    ...(data?.NotasMatutinas || []),
    ...(data?.NotasVespertinas || []),
    ...(data?.NotasExtraordinarias || []),
  ];

  return (
    <div>
      <div className="flex gap-3 mb-6">
        <input
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className="flex-1 px-4 py-3 rounded-xl focus:outline-none "
          style={{ background: "rgba(255,255,255,0.7)", border: "2px solid rgba(144,169,85,0.3)", color: "var(--evergreen)" }}
        />
        <button
          onClick={buscar}
          disabled={loading}
          className="px-6 py-3 rounded-xl transition-all hover:scale-105 flex items-center gap-2"
          style={{ background: "rgba(79,119,45,0.85)", color: "white" }}
        >
          {loading ? <Loader2 size={18} className="animate-spin" /> : <StickyNote size={18} />}
          Buscar
        </button>
      </div>
      {error && <p className="text-red-500 mb-4 text-sm">{error}</p>}

      {selected && (
        <div
          className="mb-5 p-5 rounded-xl relative"
          style={{ background: "rgba(255,255,255,0.7)", border: "1px solid rgba(144,169,85,0.4)" }}
        >
          <button onClick={() => setSelected(null)} className="absolute top-3 right-3 p-1 rounded-lg" style={{ color: "var(--hunter-green)" }}>
            <X size={18} />
          </button>
          <h4 className="font-semibold mb-2" style={{ color: "var(--evergreen)" }}>
            Nota #{selected.codNota} — {selected.codSeccion}
          </h4>
          {selected.cadenaContenido ? (
            <div className="text-sm prose max-w-none" style={{ color: "var(--hunter-green)" }}
              dangerouslySetInnerHTML={{ __html: selected.cadenaContenido }} />
          ) : (
            <p className="text-sm" style={{ color: "var(--hunter-green)" }}>Sin contenido HTML disponible.</p>
          )}
          {selected.existeDoc === "S" && (
            <a href={`${API}/documentos/doc/${selected.codNota}`} target="_blank"
              onClick={() => setDocDownloaded(true)}
              className="inline-flex items-center gap-2 mt-3 px-4 py-2 rounded-xl text-sm transition-all hover:scale-105"
              style={{ background: "rgba(79,119,45,0.85)", color: "white" }}>
              <Download size={15} /> Descargar DOC
            </a>
          )}
          {docDownloaded && <DriveFolderAccess />}
        </div>
      )}

      {noteLoading && (
        <div className="flex justify-center py-4">
          <Loader2 size={24} className="animate-spin" style={{ color: "var(--fern)" }} />
        </div>
      )}

      {allNotas.length > 0 && (
        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {allNotas.map((n: any) => (
            <button key={n.codNota} onClick={() => verNota(n.codNota)}
              className="w-full text-left px-4 py-3 rounded-xl transition-all hover:scale-[1.01]"
              style={{ background: "rgba(255,255,255,0.5)", border: "1px solid rgba(144,169,85,0.25)" }}>
              <p className="text-sm font-medium" style={{ color: "var(--evergreen)" }}>
                {n.titulo || `Nota #${n.codNota}`}
              </p>
              <p className="text-xs mt-0.5" style={{ color: "var(--hunter-green)" }}>
                {n.codSeccion} · {n.nombreCodOrgaUno}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Documentos View ──────────────────────────────────────────────────────────
function DocumentosView() {
  const [fecha, setFecha] = useState(todayInput());
  const [edicion, setEdicion] = useState("MAT");
  const [loading, setLoading] = useState<"pdf" | "epub" | null>(null);
  const [error, setError] = useState("");
  const [downloaded, setDownloaded] = useState(false);

  const descargar = async (formato: "pdf" | "epub") => {
    setLoading(formato);
    setError("");
    try {
      const res = await fetch(`${API}/diarios/obtieneDiario/${inputToDOF(fecha)}/${edicion}`);
      const json = await res.json();
      if (json.messageCode !== 200 || !json.diario) throw new Error("No hay diario para esa fecha/edición");
      window.open(`${API}/documentos/${formato}/${json.diario.codDiario}`, "_blank");
      setDownloaded(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(null);
    }
  };

  return (
    <div>
      <p className="mb-5 text-sm" style={{ color: "var(--hunter-green)" }}>
        Selecciona la fecha y edición para descargar el Diario Oficial.
      </p>
      <div className="flex flex-col gap-4">
        <input
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className="px-4 py-3 rounded-xl focus:outline-none"
          style={{ background: "rgba(255,255,255,0.7)", border: "2px solid rgba(144,169,85,0.3)", color: "var(--evergreen)" }}
        />
        <div className="flex gap-3">
          {(["MAT", "VES", "EXT"] as const).map((ed) => (
            <button key={ed} onClick={() => setEdicion(ed)}
              className="flex-1 py-3 rounded-xl transition-all hover:scale-105"
              style={{
                background: edicion === ed ? "rgba(79,119,45,0.85)" : "rgba(144,169,85,0.4)",
                color: "white", border: "1px solid rgba(255,255,255,0.3)",
              }}>
              {ed === "MAT" ? "Matutina" : ed === "VES" ? "Vespertina" : "Extraordinaria"}
            </button>
          ))}
        </div>
        <div className="flex gap-3">
          <button onClick={() => descargar("pdf")} disabled={loading !== null}
            className="flex-1 py-4 rounded-xl transition-all hover:scale-105 flex items-center justify-center gap-2"
            style={{ background: "rgba(79,119,45,0.85)", color: "white", fontSize: "1rem" }}>
            {loading === "pdf" ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
            PDF
          </button>
          <button onClick={() => descargar("epub")} disabled={loading !== null}
            className="flex-1 py-4 rounded-xl transition-all hover:scale-105 flex items-center justify-center gap-2"
            style={{ background: "rgba(49,87,44,0.85)", color: "white", fontSize: "1rem" }}>
            {loading === "epub" ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
            ePub
          </button>
        </div>
        {loading === "epub" && (
          <p className="text-sm text-center" style={{ color: "var(--hunter-green)" }}>
            Convirtiendo a ePub… esto puede tardar unos minutos dependiendo del tamaño del diario.
          </p>
        )}
        {error && <p className="text-red-500 text-sm">{error}</p>}
        {downloaded && <DriveFolderAccess />}
      </div>
    </div>
  );
}

// ─── Main DOF Page ─────────────────────────────────────────────────────────────
const VIEWS: Record<Exclude<View, "menu">, { label: string; Icon: any; color: string }> = {
  diarios:    { label: "Consultar Diario", Icon: FileText,    color: "rgba(49,87,44,0.75)" },
  documentos: { label: "Documentos",       Icon: FolderOpen,  color: "rgba(79,119,45,0.75)" },
  indicadores:{ label: "Indicadores",      Icon: TrendingUp,  color: "rgba(144,169,85,0.75)" },
  notas:      { label: "Notas",            Icon: StickyNote,  color: "rgba(79,119,45,0.75)" },
};

export default function DOF() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>("menu");

  const current = view !== "menu" ? VIEWS[view] : null;

  return (
    <div className="min-h-screen relative">
      <header className="flex items-center gap-6 px-8 py-6">
        <button
          onClick={() => (view === "menu" ? navigate("/") : setView("menu"))}
          className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 transition-all hover:scale-110 backdrop-blur-md shadow-lg"
          style={{ background: "rgba(79,119,45,0.7)", border: "1px solid rgba(255,255,255,0.3)" }}
        >
          <ArrowLeft size={24} color="white" />
        </button>
        <h1
          className="text-5xl"
          style={{ color: "var(--evergreen)", textShadow: "3px 3px 6px rgba(79,119,45,0.2)", fontWeight: "700" }}
        >
          {current ? current.label : "DOF"}
        </h1>
      </header>

      <main className="max-w-5xl mx-auto px-8 py-8">
        {view === "menu" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {(Object.entries(VIEWS) as [Exclude<View, "menu">, (typeof VIEWS)[keyof typeof VIEWS]][]).map(
              ([key, { label, Icon, color }]) => (
                <button
                  key={key}
                  onClick={() => setView(key)}
                  className="p-10 rounded-2xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl flex flex-col items-center gap-5"
                  style={{ background: color, border: "1px solid rgba(255,255,255,0.2)", color: "white" }}
                >
                  <Icon size={56} strokeWidth={1.5} />
                  <span className="text-xl">{label}</span>
                </button>
              )
            )}
          </div>
        ) : (
          <div className="rounded-2xl p-10 shadow-2xl backdrop-blur-lg"
            style={{ border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.4)" }}>
            {view === "diarios"      && <DiariosView />}
            {view === "indicadores"  && <IndicadoresView />}
            {view === "notas"        && <NotasView />}
            {view === "documentos"   && <DocumentosView />}
          </div>
        )}
      </main>
    </div>
  );
}
