import { X } from "lucide-react";
import { useId, useState } from "react";
import {
  cleanTitle,
  CoverOptions,
  loadLastColor,
  PRESET_COLORS,
  saveLastColor,
  textColorFor,
} from "../lib/portada";

interface Props {
  fileName: string;
  onConvert: (opts: CoverOptions) => void;
  onDiscard: () => void;
}

/** Tarjeta para armar la portada nueva de un PDF antes de convertirlo. */
export default function CoverCard({ fileName, onConvert, onDiscard }: Props) {
  const id = useId();
  const [title, setTitle] = useState(() => cleanTitle(fileName));
  const [author, setAuthor] = useState("");
  const [color, setColor] = useState(loadLastColor);
  const fg = textColorFor(color);

  const convert = () => {
    saveLastColor(color);
    onConvert({ title: title.trim(), author: author.trim(), color });
  };

  const inputStyle = {
    background: "rgba(255,255,255,0.7)",
    border: "1px solid rgba(144,169,85,0.4)",
    color: "var(--evergreen)",
  };

  return (
    <div
      data-testid="cover-card"
      className="relative flex flex-col sm:flex-row gap-5 p-5 rounded-xl backdrop-blur-sm"
      style={{ background: "rgba(255,255,255,0.5)", border: "1px solid rgba(144,169,85,0.3)" }}
    >
      <button
        type="button"
        aria-label="Descartar"
        onClick={onDiscard}
        className="absolute top-3 right-3 p-1 rounded-lg"
        style={{ color: "var(--hunter-green)" }}
      >
        <X size={16} />
      </button>

      {/* Vista previa aproximada; la portada real la dibuja el servidor. */}
      <div
        data-testid="cover-preview"
        className="mx-auto sm:mx-0 self-start flex-shrink-0 w-32 aspect-[3/4] rounded-md shadow-lg flex flex-col items-center px-3 text-center overflow-hidden"
        style={{ backgroundColor: color, color: fg, fontFamily: "Georgia, 'Times New Roman', serif" }}
      >
        <p className="mt-[22%] text-[11px] font-bold uppercase leading-tight break-words w-full line-clamp-6">
          {title || cleanTitle(fileName)}
        </p>
        <div className="mt-auto mb-2 w-6 h-px" style={{ background: fg }} />
        <p className="mb-[22%] text-[8px] break-words w-full">{author}</p>
      </div>

      <div className="flex-1 min-w-0 space-y-3">
        <p className="text-xs truncate pr-6" style={{ color: "var(--hunter-green)" }}>
          {fileName}
        </p>
        <div>
          <label htmlFor={`${id}-t`} className="block text-xs mb-1" style={{ color: "var(--hunter-green)" }}>
            Título
          </label>
          <input
            id={`${id}-t`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm"
            style={inputStyle}
          />
        </div>
        <div>
          <label htmlFor={`${id}-a`} className="block text-xs mb-1" style={{ color: "var(--hunter-green)" }}>
            Autor
          </label>
          <input
            id={`${id}-a`}
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm"
            style={inputStyle}
          />
        </div>
        <div>
          <span id={`${id}-f`} className="block text-xs mb-1" style={{ color: "var(--hunter-green)" }}>
            Fondo
          </span>
          <div role="radiogroup" aria-labelledby={`${id}-f`} className="flex flex-wrap items-center gap-2">
            {PRESET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={c}
                onClick={() => setColor(c)}
                className="w-7 h-7 rounded-full transition-transform hover:scale-110"
                style={{
                  background: c,
                  boxShadow: color === c ? "0 0 0 2px white, 0 0 0 4px var(--fern)" : "0 0 0 1px rgba(0,0,0,0.15)",
                }}
              />
            ))}
            <input
              type="color"
              aria-label="Otro color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-7 h-7 rounded-full cursor-pointer border-0 p-0 bg-transparent"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={convert}
            className="px-5 py-2 rounded-lg text-sm font-medium text-white shadow"
            style={{ background: "var(--fern)" }}
          >
            Convertir
          </button>
        </div>
      </div>
    </div>
  );
}
