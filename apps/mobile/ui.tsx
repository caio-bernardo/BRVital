import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";

// Tokens do DESIGN.md. O verde é o da logo; o creme é o da estrela.
export const colors = {
  green: "#45B08C",
  greenDeep: "#0B3B2D",
  greenSoft: "#E3F3EC",
  wine: "#5A1E16",
  cream: "#FBE4BA",
  creamSoft: "#FDF3DE",
  ink: "#2A2524",
  muted: "#5C6660",
  line: "#DDE5E0",
  mist: "#F3F6F4",
  page: "#E6ECE8",
  surface: "#FFFFFF",
  danger: "#B3263A",
  dangerSoft: "#FBEAEC",
  amber: "#E8B923",
  amberSoft: "#FFF6D6",
};
const display = "BricolageGrotesque_700Bold";
const displayMedium = "BricolageGrotesque_600SemiBold";
const text = "Figtree_400Regular";
const textStrong = "Figtree_600SemiBold";
const lift =
  "0 1px 2px rgba(11, 59, 45, 0.06), 0 10px 28px rgba(11, 59, 45, 0.07)";

export function Copy({
  children,
  muted = false,
  style,
}: {
  children: ReactNode;
  muted?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text style={[styles.body, muted && styles.muted, style]}>{children}</Text>
  );
}
export function Title({
  children,
  question = false,
}: {
  children: ReactNode;
  question?: boolean;
}) {
  return (
    <Text
      accessibilityRole="header"
      style={[styles.title, question && styles.question]}
    >
      {children}
    </Text>
  );
}

type IconName = "back" | "menu" | "close" | "search" | "locate" | "check";
/** Ícones desenhados com Views: iguais na web e no nativo, sem fonte de ícones. */
export function Icon({
  name,
  color = colors.ink,
}: {
  name: IconName;
  color?: string;
}) {
  const bar: ViewStyle = {
    width: 18,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: color,
  };
  return (
    <View aria-hidden style={styles.icon}>
      {name === "back" && (
        <View
          style={{
            width: 11,
            height: 11,
            marginLeft: 4,
            borderLeftWidth: 2.5,
            borderBottomWidth: 2.5,
            borderColor: color,
            transform: [{ rotate: "45deg" }],
          }}
        />
      )}
      {name === "menu" && (
        <View style={{ gap: 4 }}>
          <View style={bar} />
          <View style={bar} />
          <View style={bar} />
        </View>
      )}
      {name === "close" && (
        <>
          <View
            style={[bar, { position: "absolute", transform: [{ rotate: "45deg" }] }]}
          />
          <View
            style={[bar, { position: "absolute", transform: [{ rotate: "-45deg" }] }]}
          />
        </>
      )}
      {name === "search" && (
        <>
          <View
            style={{
              width: 14,
              height: 14,
              borderRadius: 7,
              borderWidth: 2.5,
              borderColor: color,
              marginRight: 4,
              marginBottom: 4,
            }}
          />
          <View
            style={{
              position: "absolute",
              right: 3,
              bottom: 5,
              width: 8,
              height: 2.5,
              borderRadius: 2,
              backgroundColor: color,
              transform: [{ rotate: "45deg" }],
            }}
          />
        </>
      )}
      {name === "locate" && (
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: 9,
            borderWidth: 2.5,
            borderColor: color,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }}
          />
        </View>
      )}
      {name === "check" && (
        <View
          style={{
            width: 7,
            height: 12,
            marginBottom: 3,
            borderRightWidth: 2.5,
            borderBottomWidth: 2.5,
            borderColor: color,
            transform: [{ rotate: "45deg" }],
          }}
        />
      )}
    </View>
  );
}
export function IconButton({
  name,
  label,
  onPress,
  disabled = false,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.7 }]}
    >
      <Icon name={name} />
    </Pressable>
  );
}
/**
 * Barra superior única. Na home mostra a marca e o menu; nas demais telas,
 * voltar e o nome da etapa.
 */
export function Header({
  logo,
  title,
  onBack,
  onMenu,
  busy = false,
}: {
  logo: ImageSourcePropType;
  title?: string;
  onBack?: () => void;
  onMenu?: () => void;
  busy?: boolean;
}) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <IconButton name="back" label="Voltar" onPress={onBack} />
      ) : (
        <Image
          source={logo}
          accessibilityLabel="BR Vital"
          resizeMode="contain"
          style={styles.brandMark}
        />
      )}
      {title ? (
        <Text numberOfLines={1} style={styles.headerTitle}>
          {title}
        </Text>
      ) : (
        <Text aria-hidden style={styles.brandName}>
          BR Vital
        </Text>
      )}
      {busy && (
        <ActivityIndicator
          accessibilityLabel="Carregando"
          color={colors.green}
          size="small"
        />
      )}
      {onMenu && <IconButton name="menu" label="Abrir menu" onPress={onMenu} />}
    </View>
  );
}
/**
 * `primary`: a ação dominante da tela (verde). `quiet`: navegação secundária.
 * `danger`: ação destrutiva. `hint`: segunda linha dentro do botão.
 */
export function Button({
  children,
  onPress,
  primary = false,
  disabled = false,
  danger = false,
  quiet = false,
  hint,
}: {
  children: ReactNode;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  danger?: boolean;
  quiet?: boolean;
  hint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary && styles.primary,
        quiet && styles.quiet,
        danger && styles.dangerButton,
        !!hint && styles.buttonTall,
        disabled && { opacity: 0.55 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.985 }] },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          primary && { color: colors.greenDeep },
          quiet && { color: colors.wine },
          danger && { color: colors.danger },
          !!hint && styles.buttonTextTall,
        ]}
      >
        {children}
      </Text>
      {!!hint && (
        <Text aria-hidden style={styles.buttonHint}>
          {hint}
        </Text>
      )}
    </Pressable>
  );
}
/** Resposta do questionário: pílula com a letra da opção ou caixa de seleção. */
export function OptionPill({
  mark,
  children,
  onPress,
  selected = false,
  checkbox = false,
  disabled = false,
}: {
  mark: string;
  children: string;
  onPress: () => void;
  selected?: boolean;
  checkbox?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={checkbox ? "checkbox" : "button"}
      accessibilityLabel={children}
      accessibilityState={{ disabled }}
      // O estado desmarcado também precisa chegar ao leitor de tela.
      aria-checked={checkbox ? selected : undefined}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        selected && styles.pillSelected,
        disabled && { opacity: 0.55 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.985 }] },
      ]}
    >
      <View
        aria-hidden
        style={[
          styles.pillMark,
          checkbox && { borderRadius: 8 },
          selected && { backgroundColor: colors.green },
        ]}
      >
        {checkbox ? (
          selected && <Icon name="check" color={colors.greenDeep} />
        ) : (
          <Text style={styles.pillMarkText}>{mark}</Text>
        )}
      </View>
      <Text style={styles.pillText}>{children}</Text>
    </Pressable>
  );
}
export function Progress({ answered, total }: { answered: number; total: number }) {
  // A pergunta em tela é a seguinte às já respondidas.
  const current = Math.min(total, answered + 1);
  return (
    <View style={styles.progressRow}>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: total, now: answered }}
        style={styles.progress}
      >
        <View
          style={[
            styles.progressFill,
            { width: `${total ? (answered / total) * 100 : 0}%` },
          ]}
        />
      </View>
      <Text style={styles.progressText}>
        {current} de {total}
      </Text>
    </View>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        placeholderTextColor="#8A948E"
        {...props}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          props.onBlur?.(event);
        }}
        style={[styles.input, focused && styles.inputFocused, props.style]}
      />
    </View>
  );
}
/** Campo de busca: o rótulo é lido por leitores de tela; o ícone o representa na tela. */
export function SearchField({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.search, focused && styles.inputFocused]}>
      <Icon name="search" color={colors.muted} />
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        placeholderTextColor="#8A948E"
        {...props}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.searchInput}
      />
    </View>
  );
}
export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}
/** Faixa de urgência: a cor acompanha sempre o texto do nível. */
export function Urgency({
  level,
  children,
}: {
  level: number;
  children: ReactNode;
}) {
  const tone =
    level <= 2
      ? { bar: colors.danger, fill: colors.dangerSoft }
      : level === 3
        ? { bar: colors.amber, fill: colors.amberSoft }
        : { bar: colors.green, fill: colors.greenSoft };
  return (
    <View
      style={[
        styles.urgency,
        { borderLeftColor: tone.bar, backgroundColor: tone.fill },
      ]}
    >
      {children}
    </View>
  );
}
/**
 * Senha em formato de canhoto: creme enquanto o hospital não confirma,
 * vinho quando há código confirmado. O estado também está no texto.
 */
export function TicketStub({
  code,
  position,
  children,
}: {
  code: string | null;
  position?: number | null;
  children: ReactNode;
}) {
  return (
    <View style={styles.stub}>
      <View style={[styles.stubTop, !code && styles.stubTopPending]}>
        <Text
          style={[
            styles.code,
            !code && { color: colors.wine },
            !!code && code.length > 10 && styles.codeLong,
          ]}
        >
          {code ?? "Pendente"}
        </Text>
        {!!code && !!position && (
          <View
            accessible
            accessibilityLabel={`${position}º na fila`}
            style={styles.stubPosition}
          >
            <Text aria-hidden style={styles.stubPositionNumber}>
              {position}º
            </Text>
            <Text aria-hidden style={styles.stubPositionLabel}>
              na fila
            </Text>
          </View>
        )}
      </View>
      <View style={styles.stubSeam}>
        <View style={[styles.stubNotch, { left: -11 }]} />
        <View style={styles.stubDash} />
        <View style={[styles.stubNotch, { right: -11 }]} />
      </View>
      <View style={styles.stubBody}>{children}</View>
    </View>
  );
}

export interface MapPoint {
  id: string;
  latitude: number;
  longitude: number;
  label: string;
  kind: "hospital" | "user";
}
const TILE = 256;
// Tiles públicos do OpenStreetMap, sem chave. Para volume real, aponte
// EXPO_PUBLIC_MAP_TILES para um provedor contratado ({z}/{x}/{y}).
const tileUrl =
  process.env.EXPO_PUBLIC_MAP_TILES ||
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const tileCredit = process.env.EXPO_PUBLIC_MAP_CREDIT || "© OpenStreetMap";
const project = (latitude: number, longitude: number, zoom: number) => {
  const scale = TILE * 2 ** zoom;
  const sin = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
};
/** Distância em linha reta (haversine), em quilômetros. */
export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
/**
 * Mapa sem SDK nem chave: mosaico de tiles do OpenStreetMap com pinos
 * posicionados por projeção Web Mercator. Sem rede, os pinos continuam sobre
 * o fundo liso. `route` liga o usuário ao primeiro hospital por uma linha
 * pontilhada reta, que não representa o trajeto pelas ruas.
 */
export function MapView({
  points,
  height = 220,
  selectedId,
  onSelect,
  route = false,
  label,
}: {
  points: MapPoint[];
  height?: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  route?: boolean;
  label: string;
}) {
  const [width, setWidth] = useState(380);
  const padding = 44;
  let zoom = 15;
  if (points.length > 1) {
    for (zoom = 16; zoom > 9; zoom--) {
      const projected = points.map((p) => project(p.latitude, p.longitude, zoom));
      const xs = projected.map((p) => p.x);
      const ys = projected.map((p) => p.y);
      if (
        Math.max(...xs) - Math.min(...xs) <= width - 2 * padding &&
        Math.max(...ys) - Math.min(...ys) <= height - 2 * padding - 16
      )
        break;
    }
  }
  const projected = points.map((p) => ({
    ...p,
    ...project(p.latitude, p.longitude, zoom),
  }));
  // Sem pontos, centraliza na Praça da Sé.
  const fallback = project(-23.5505, -46.6333, zoom);
  const xs = projected.length ? projected.map((p) => p.x) : [fallback.x];
  const ys = projected.length ? projected.map((p) => p.y) : [fallback.y];
  const left = (Math.min(...xs) + Math.max(...xs)) / 2 - width / 2;
  // Os pinos crescem para cima da coordenada; o deslocamento os mantém no quadro.
  const top = (Math.min(...ys) + Math.max(...ys)) / 2 - height / 2 - 12;
  const tiles: { key: string; x: number; y: number; uri: string }[] = [];
  const max = 2 ** zoom;
  for (let tx = Math.floor(left / TILE); tx * TILE < left + width; tx++) {
    for (let ty = Math.floor(top / TILE); ty * TILE < top + height; ty++) {
      if (ty < 0 || ty >= max) continue;
      const wrapped = ((tx % max) + max) % max;
      tiles.push({
        key: `${zoom}/${tx}/${ty}`,
        x: tx * TILE - left,
        y: ty * TILE - top,
        uri: tileUrl
          .replace("{z}", String(zoom))
          .replace("{x}", String(wrapped))
          .replace("{y}", String(ty)),
      });
    }
  }
  const user = projected.find((p) => p.kind === "user");
  const target = projected.find((p) => p.kind === "hospital");
  const dots: { x: number; y: number }[] = [];
  if (route && user && target) {
    const steps = Math.floor(Math.hypot(target.x - user.x, target.y - user.y) / 12);
    for (let i = 1; i < steps; i++)
      dots.push({
        x: user.x + ((target.x - user.x) * i) / steps - left,
        y: user.y + ((target.y - user.y) * i) / steps - top,
      });
  }
  return (
    <View
      accessibilityLabel={label}
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width);
        if (next > 0 && next !== width) setWidth(next);
      }}
      style={[styles.map, { height }]}
    >
      {tiles.map((tile) => (
        <Image
          key={tile.key}
          aria-hidden
          source={{ uri: tile.uri }}
          style={{
            position: "absolute",
            left: tile.x,
            top: tile.y,
            width: TILE,
            height: TILE,
          }}
        />
      ))}
      {/* Véu claro: aproxima o mapa da paleta e destaca os pinos. */}
      <View aria-hidden style={styles.mapVeil} />
      {dots.map((dot, index) => (
        <View
          key={index}
          aria-hidden
          style={[styles.mapDot, { left: dot.x - 2.5, top: dot.y - 2.5 }]}
        />
      ))}
      {projected.map((point) => {
        const selected = point.id === selectedId;
        if (point.kind === "user")
          return (
            <View
              key={point.id}
              accessible
              accessibilityLabel={point.label}
              style={[
                styles.mapUser,
                { left: point.x - left - 13, top: point.y - top - 13 },
              ]}
            >
              <View style={styles.mapUserDot} />
            </View>
          );
        return (
          <Pressable
            key={point.id}
            accessibilityRole={onSelect ? "button" : "image"}
            accessibilityLabel={
              onSelect ? `Ver ${point.label} no mapa` : point.label
            }
            disabled={!onSelect}
            onPress={() => onSelect?.(point.id)}
            hitSlop={10}
            style={[
              styles.mapPinWrap,
              { left: point.x - left - 15, top: point.y - top - 36 },
              selected && { zIndex: 2 },
            ]}
          >
            <View
              style={[styles.mapPin, selected && { backgroundColor: colors.green }]}
            >
              <View
                style={[
                  styles.mapPinDot,
                  selected && { backgroundColor: colors.greenDeep },
                ]}
              />
            </View>
          </Pressable>
        );
      })}
      <Text style={styles.mapCredit}>{tileCredit}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  column: {
    flex: 1,
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    backgroundColor: colors.mist,
    boxShadow: "0 24px 80px rgba(11, 59, 45, 0.12)",
  },
  scroll: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  headerTitle: {
    flex: 1,
    fontFamily: textStrong,
    fontSize: 17,
    lineHeight: 24,
    color: colors.ink,
  },
  brandMark: { width: 54, height: 32, marginLeft: 4 },
  brandName: {
    fontFamily: display,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
    color: colors.wine,
    flexGrow: 1,
    flexShrink: 1,
  },
  icon: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 4,
    backgroundColor: colors.mist,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  body: {
    fontFamily: text,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 24,
  },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  strong: { fontFamily: textStrong },
  title: {
    fontFamily: display,
    color: colors.wine,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.6,
    marginTop: 8,
    marginBottom: 4,
  },
  question: {
    fontFamily: displayMedium,
    color: colors.ink,
    fontSize: 21,
    lineHeight: 27,
    letterSpacing: -0.2,
    marginTop: 4,
    marginBottom: 0,
  },
  section: { marginTop: 16 },
  button: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 18,
    minHeight: 54,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonTall: {
    alignItems: "flex-start",
    paddingVertical: 18,
    paddingHorizontal: 22,
    borderRadius: 20,
    gap: 2,
  },
  primary: {
    backgroundColor: colors.green,
    borderColor: colors.green,
    boxShadow: "0 8px 20px rgba(69, 176, 140, 0.35)",
  },
  quiet: {
    backgroundColor: "transparent",
    borderColor: "transparent",
    minHeight: 44,
    paddingVertical: 10,
  },
  dangerButton: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerSoft,
  },
  buttonText: {
    fontFamily: textStrong,
    fontSize: 17,
    lineHeight: 24,
    color: colors.ink,
    textAlign: "center",
  },
  buttonTextTall: { fontSize: 20, lineHeight: 26, textAlign: "left" },
  buttonHint: {
    fontFamily: text,
    fontSize: 14,
    lineHeight: 20,
    color: colors.greenDeep,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 20,
    borderRadius: 30,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  pillSelected: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  pillMark: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.mist,
  },
  pillMarkText: {
    fontFamily: textStrong,
    fontSize: 15,
    lineHeight: 20,
    color: colors.muted,
  },
  pillText: {
    flex: 1,
    fontFamily: textStrong,
    fontSize: 17,
    lineHeight: 24,
    color: colors.ink,
  },
  field: { gap: 6 },
  label: {
    color: colors.ink,
    fontFamily: textStrong,
    fontSize: 14,
    lineHeight: 20,
  },
  input: {
    minHeight: 54,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: colors.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontFamily: text,
    fontSize: 16,
    color: colors.ink,
  },
  inputFocused: { borderColor: colors.green },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    fontFamily: text,
    fontSize: 16,
    color: colors.ink,
    outlineWidth: 0,
  },
  card: {
    borderRadius: 20,
    backgroundColor: colors.surface,
    padding: 18,
    gap: 8,
    boxShadow: lift,
  },
  row: {
    paddingVertical: 14,
    gap: 2,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  rowTitle: {
    fontFamily: textStrong,
    fontSize: 17,
    lineHeight: 24,
    color: colors.ink,
  },
  stack: { gap: 10 },
  warning: {
    backgroundColor: colors.creamSoft,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  warningText: { fontSize: 14, lineHeight: 20 },
  error: {
    backgroundColor: colors.dangerSoft,
    borderLeftWidth: 4,
    borderLeftColor: colors.danger,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  notice: {
    backgroundColor: colors.greenSoft,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  urgency: {
    borderLeftWidth: 4,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 4,
  },
  link: {
    fontFamily: textStrong,
    color: colors.danger,
    textDecorationLine: "underline",
  },
  stub: {
    borderRadius: 24,
    backgroundColor: colors.surface,
    overflow: "hidden",
    boxShadow: lift,
  },
  stubTop: {
    backgroundColor: colors.wine,
    paddingVertical: 26,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
  },
  stubTopPending: { backgroundColor: colors.cream },
  stubPosition: {
    alignItems: "center",
    paddingLeft: 18,
    borderLeftWidth: 1,
    borderColor: "rgba(251, 228, 186, 0.35)",
  },
  stubPositionNumber: {
    fontFamily: display,
    fontSize: 28,
    lineHeight: 32,
    color: colors.cream,
    fontVariant: ["tabular-nums"],
  },
  stubPositionLabel: {
    fontFamily: text,
    fontSize: 14,
    lineHeight: 18,
    color: colors.cream,
  },
  stubSeam: { height: 0, justifyContent: "center", zIndex: 1 },
  stubNotch: {
    position: "absolute",
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.mist,
  },
  stubDash: {
    marginHorizontal: 20,
    borderTopWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.mist,
  },
  stubBody: { padding: 20, paddingTop: 22, gap: 4 },
  code: {
    fontFamily: display,
    fontSize: 44,
    lineHeight: 50,
    letterSpacing: 2,
    color: colors.cream,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  codeLong: { fontSize: 22, lineHeight: 30, letterSpacing: 0.5 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  progress: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.line,
    overflow: "hidden",
  },
  progressFill: { height: 6, borderRadius: 999, backgroundColor: colors.green },
  progressText: {
    fontFamily: textStrong,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    fontVariant: ["tabular-nums"],
  },
  map: {
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#E4EAE6",
    borderWidth: 1,
    borderColor: colors.line,
  },
  mapVeil: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(243, 246, 244, 0.42)",
  },
  mapPinWrap: {
    position: "absolute",
    width: 30,
    height: 38,
    alignItems: "center",
  },
  mapPin: {
    width: 26,
    height: 26,
    marginTop: 4,
    borderTopLeftRadius: 13,
    borderTopRightRadius: 13,
    borderBottomLeftRadius: 13,
    borderBottomRightRadius: 2,
    backgroundColor: colors.wine,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "45deg" }],
    boxShadow: "0 2px 6px rgba(42, 37, 36, 0.3)",
  },
  mapPinDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.cream,
  },
  mapUser: {
    position: "absolute",
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(69, 176, 140, 0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  mapUserDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.green,
    borderWidth: 2.5,
    borderColor: colors.surface,
  },
  mapDot: {
    position: "absolute",
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.wine,
  },
  mapCredit: {
    position: "absolute",
    right: 0,
    bottom: 0,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderTopLeftRadius: 8,
    fontFamily: text,
    fontSize: 10,
    lineHeight: 14,
    color: colors.muted,
    backgroundColor: "rgba(255, 255, 255, 0.85)",
  },
  sheetScrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-end",
    backgroundColor: "rgba(42, 37, 36, 0.4)",
  },
  sheet: {
    padding: 20,
    paddingBottom: 28,
    gap: 8,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.mist,
  },
});
