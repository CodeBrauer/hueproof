import { SourceLink } from "@/components/source-link";
import { useOmitSmallInk } from "@/hooks/use-omit-small-ink";
import { useLocale, useT } from "@/i18n/context";
import { formatPercent } from "@/i18n/locales";
import { contrastTier, contrastValue, formatContrast, type ContrastMode } from "@/lib/color/contrast";
import { CONFUSABLE_BELOW, MARGINAL_BELOW, type PairDifference } from "@/lib/color/difference";
import { colorFormats } from "@/lib/color/formats";
import { classifyTemperature, temperatureBalance } from "@/lib/color/temperature";
import { simulate, VISION_TYPES } from "@/lib/color/vision";
import type { ExportColor } from "@/lib/export";
import { REFERENCES } from "@/lib/references";
import { SITE_NAME } from "@/lib/site";

const REPORT_FORMATS: readonly string[] = ["hex", "rgb", "cmyk"];

function PrintSwatch({ hex }: { hex: string }) {
  return <span className="palette-report-swatch" style={{ backgroundColor: hex }} aria-hidden="true" />;
}

function ContrastResult({ mode, text, background }: { mode: ContrastMode; text: string; background: string }) {
  const t = useT();
  const value = contrastValue(mode, text, background);
  return <>{t.decimal(formatContrast(mode, value))} · {t.tiers.badges[mode][contrastTier(mode, value)]}</>;
}

function ContrastReport({ hexes, pairs }: { hexes: string[]; pairs: PairDifference[] }) {
  const t = useT();
  return (
    <section>
      <h2>{t.tabs.contrast}</h2>
      <p>{t.contrast.notes.wcag} <SourceLink reference={REFERENCES.wcagContrast} /></p>
      <p>{t.contrast.notes.apca} <SourceLink reference={REFERENCES.apca} /></p>
      <table>
        <thead>
          <tr>
            <th scope="col">{t.paletteReport.pair}</th>
            <th scope="col">{t.paletteReport.wcag}</th>
            <th scope="col">{t.paletteReport.apca}<br />{t.paletteReport.apcaForward}</th>
            <th scope="col">{t.paletteReport.apca}<br />{t.paletteReport.apcaReverse}</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map(({ a, b }) => (
            <tr key={`${a}-${b}`}>
              <th scope="row">{a + 1} / {b + 1}</th>
              <td><ContrastResult mode="wcag" text={hexes[a]} background={hexes[b]} /></td>
              <td><ContrastResult mode="apca" text={hexes[a]} background={hexes[b]} /></td>
              <td><ContrastResult mode="apca" text={hexes[b]} background={hexes[a]} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function VisionReport({ hexes, pairs }: { hexes: string[]; pairs: PairDifference[] }) {
  const t = useT();
  return (
    <section>
      <h2>{t.tabs.vision}</h2>
      <table>
        <caption>{t.vision.looksTitle}</caption>
        <thead>
          <tr>
            <th scope="col">{t.paletteReport.visionType}</th>
            {hexes.map((_, index) => <th key={index} scope="col">{index + 1}</th>)}
          </tr>
        </thead>
        <tbody>
          {VISION_TYPES.map(({ id }) => (
            <tr key={id}>
              <th scope="row">{t.vision.types[id].label}</th>
              {hexes.map((hex, index) => {
                const simulated = simulate(hex, id);
                return (
                  <td key={index} aria-label={simulated}>
                    <PrintSwatch hex={simulated} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <h3>{t.vision.pairsTitle}</h3>
      <p>{t.vision.pairsText}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">{t.paletteReport.pair}</th>
            <th scope="col">ΔE</th>
            <th scope="col">{t.paletteReport.distinctness}</th>
            <th scope="col">{t.paletteReport.worstVision}</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map(({ a, b, worst, worstVision, category }) => (
            <tr key={`${a}-${b}`}>
              <th scope="row">{a + 1} / {b + 1}</th>
              <td>{t.decimal(worst.toFixed(1))}</td>
              <td>{t.vision.categories[category]}</td>
              <td>{t.vision.types[worstVision].label}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {t.vision.method(
          <SourceLink reference={REFERENCES.visionModel} />,
          <SourceLink reference={REFERENCES.colorDifference} />,
          CONFUSABLE_BELOW,
          MARGINAL_BELOW,
        )}
      </p>
    </section>
  );
}

export function PaletteReport({ colors, pairs }: { colors: ExportColor[]; pairs?: PairDifference[] }) {
  const t = useT();
  const locale = useLocale();
  const hexes = colors.map((color) => color.hex);
  const balance = pairs ? temperatureBalance(hexes) : null;
  const [omitSmallInk] = useOmitSmallInk();

  return (
    <article className="palette-report">
      <h1>{SITE_NAME} · {t.paletteReport.title}</h1>
      <table>
        <thead>
          <tr>
            <th scope="col">{t.paletteReport.color}</th>
            {REPORT_FORMATS.map((id) => <th key={id} scope="col">{id.toUpperCase()}</th>)}
            {pairs && <th scope="col">{t.tabs.temperature}</th>}
          </tr>
        </thead>
        <tbody>
          {colors.map(({ hex, name }, index) => (
            <tr key={index}>
              <th scope="row"><PrintSwatch hex={hex} /> {index + 1}. {name}</th>
              {colorFormats(hex, { omitSmallInk }).filter(({ id }) => REPORT_FORMATS.includes(id)).map(({ id, plain }) => (
                <td key={id}>{id === "hex" ? `#${plain}` : plain}</td>
              ))}
              {pairs && <td>{t.temperature.labels[classifyTemperature(hex)]}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p>{t.paletteReport.cmykNote}</p>
      {pairs && balance && (
        <>
          <section>
            <h2>{t.tabs.temperature}</h2>
            <p>
              {(["warm", "neutral", "cool"] as const)
                .map((key) => `${t.temperature.labels[key]} ${formatPercent(locale, balance[key])}`)
                .join(" · ")}
            </p>
            <p>{t.temperature.note(<SourceLink reference={REFERENCES.colorHeat} />)}</p>
          </section>
          <ContrastReport hexes={hexes} pairs={pairs} />
          <VisionReport hexes={hexes} pairs={pairs} />
        </>
      )}
    </article>
  );
}
