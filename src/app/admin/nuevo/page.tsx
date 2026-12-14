import Link from "next/link";
import { Cabecera } from "@/components/Cabecera";
import { Formulario } from "./Formulario";

export default function Nuevo() {
  return (
    <>
      <Cabecera icono="shield" titulo="Nuevo prestador" bajada="Se crea con sus 6 puntos de verificación DP 4.2 y una persona de Calidad que lo administra.">
        <Link className="btn" href="/admin">Volver</Link>
      </Cabecera>
      <Formulario />
    </>
  );
}
