// KOF es software libre bajo la AGPL-3.0. La sección 13 de la licencia pide
// ofrecer el código fuente a quien use la app por la red: este enlace lo hace
// visible en todas las pantallas.
export const SOURCE_URL = "https://github.com/sanchezpili6/KOF";

export default function SourceLink() {
  return (
    <a
      href={SOURCE_URL}
      target="_blank"
      rel="noopener noreferrer"
      title="KOF es software libre (AGPL-3.0)"
      className="fixed bottom-2 right-3 z-50 text-xs text-gray-500 opacity-70 underline-offset-2 hover:underline hover:opacity-100"
    >
      Código fuente · AGPL-3.0
    </a>
  );
}
