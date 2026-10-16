import { Image, type DimensionValue } from 'react-native';
import { SvgXml } from 'react-native-svg';

/**
 * Renders one asset's picture, whichever form it's in: inline SVG (the dev
 * pack) or a `uri` — including a data: URI, which is how a real pack (a
 * tutor's own photo, or one the AI just annotated from the camera) stores a
 * raster photo without needing Metro's static asset bundling at all.
 * Nothing (not even a placeholder) when the asset has neither — callers that
 * want a placeholder render their own Icon fallback instead.
 */
export function AssetImage({ asset, size }: { asset: { svg?: string; uri?: string } | null | undefined; size: DimensionValue }) {
  if (asset?.svg) return <SvgXml xml={asset.svg} width={size as number | string} height={size as number | string} />;
  if (asset?.uri) return <Image source={{ uri: asset.uri }} style={{ width: size, height: size }} resizeMode="contain" />;
  return null;
}
