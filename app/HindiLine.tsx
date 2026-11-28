// A main Hindi line with an optional small grey English hint underneath.
export default function HindiLine({
  hi,
  en,
  hints,
  className = "",
  hintClassName = "text-gray-600",
}: {
  hi: string;
  en?: string;
  hints: boolean;
  className?: string;
  hintClassName?: string; // override the hint colour, e.g. on a coloured button
}) {
  return (
    <div className={className}>
      <p lang="hi">{hi}</p>
      {hints && en ? (
        <p lang="en" className={`mt-1 text-base font-normal ${hintClassName}`}>
          {en}
        </p>
      ) : null}
    </div>
  );
}
