// A main Hindi line with an optional small grey English hint underneath.
export default function HindiLine({
  hi,
  en,
  hints,
  className = "",
}: {
  hi: string;
  en?: string;
  hints: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <p lang="hi">{hi}</p>
      {hints && en ? (
        <p lang="en" className="mt-1 text-base font-normal text-gray-600">
          {en}
        </p>
      ) : null}
    </div>
  );
}
