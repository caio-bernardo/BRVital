import { useFonts } from "expo-font";
import { BricolageGrotesque_600SemiBold } from "@expo-google-fonts/bricolage-grotesque/600SemiBold";
import { BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque/700Bold";
import { Figtree_400Regular } from "@expo-google-fonts/figtree/400Regular";
import { Figtree_600SemiBold } from "@expo-google-fonts/figtree/600SemiBold";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView, View } from "react-native";
import { PatientApp } from "./PatientApp";
import { Copy, styles } from "./ui";

export default function App() {
  const [loaded, error] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    Figtree_400Regular,
    Figtree_600SemiBold,
  });
  return (
    <SafeAreaView style={styles.page}>
      <StatusBar style="dark" />
      {loaded || error ? (
        <PatientApp />
      ) : (
        <View style={[styles.column, { padding: 20, gap: 12 }]}>
          <Copy>Carregando BR Vital…</Copy>
        </View>
      )}
    </SafeAreaView>
  );
}
