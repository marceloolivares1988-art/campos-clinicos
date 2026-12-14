// Crea (o reactiva) una cuenta de Admin Ranvi con una clave temporal que se cambia al entrar.
// Uso: npx tsx scripts/crear-admin.ts correo@ranvi.cl "Nombre Apellido"
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const [email, ...nombre] = process.argv.slice(2);
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !nombre.length) {
  console.error('Uso: npx tsx scripts/crear-admin.ts correo@dominio.cl "Nombre Apellido"');
  process.exit(1);
}
const prisma = new PrismaClient();
(async () => {
  const clave = randomBytes(9).toString("base64url");
  const passwordHash = await bcrypt.hash(clave, 10);
  const correo = email.trim().toLowerCase();
  await prisma.usuario.upsert({
    where: { email: correo },
    update: { esAdminRanvi: true, activo: true, passwordHash, debeCambiarClave: true },
    create: { email: correo, nombre: nombre.join(" "), passwordHash, esAdminRanvi: true, debeCambiarClave: true },
  });
  console.log(`Admin Ranvi listo: ${correo}\nClave temporal: ${clave}\n(se pide cambiarla al entrar)`);
  await prisma.$disconnect();
})();
