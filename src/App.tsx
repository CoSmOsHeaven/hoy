import { getCurrentWindow } from "@tauri-apps/api/window";
import { MotionConfig } from "motion/react-sync";
import Aviso from "./ventanas/Aviso";
import Captura from "./ventanas/Captura";
import Opciones from "./ventanas/Opciones";
import Panel from "./ventanas/Panel";
import Vuelo from "./ventanas/Vuelo";
import { useTema } from "./ventanas/useTema";
import { useTinte } from "./ventanas/useTinte";

// Todas las ventanas cargan el mismo index.html; cada una pinta lo suyo según su label.
const vistas: Record<string, () => React.JSX.Element> = {
  panel: Panel,
  captura: Captura,
  opciones: Opciones,
  aviso: Aviso,
};

export default function App() {
  // El vuelo ocupa toda la pantalla: ni tinte ni tema, solo la luz.
  return getCurrentWindow().label === "vuelo" ? <Vuelo /> : <Ventana />;
}

function Ventana() {
  const { label } = getCurrentWindow();
  const Vista = vistas[label];
  const tinte = useTinte();
  useTema();
  // reducedMotion="user": si el sistema pide reducir movimiento, las animaciones se quitan.
  return (
    <MotionConfig reducedMotion="user">
      {/* El aviso no tiene cristal que teñir: alrededor de la isla no hay nada. */}
      <div className="ventana" style={label === "aviso" ? undefined : { backgroundColor: tinte }}>
        {Vista ? <Vista /> : null}
      </div>
    </MotionConfig>
  );
}
