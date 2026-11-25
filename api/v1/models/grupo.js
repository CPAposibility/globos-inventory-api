// -------------------------------------------------------------
//  Archivo: grupo.js
//  Ubicación: server/api/v1/models/grupo.js
//  Función: Modelo de la tabla "grupo" = TEMÁTICA GLOBAL (Personajes,
//  Eventos, Equipo de fútbol...). Ya no pertenece a una sección: un
//  producto de CUALQUIER sección (CD-5, Arcos de globo, Globos de
//  personajes...) puede llevar la temática "Personajes", y la landing
//  muestra todo lo de una temática junto, sin importar la sección.
// -------------------------------------------------------------
import { DataTypes } from "sequelize";
import sequelize from "../config/db.js";

const Grupo = sequelize.define("Grupo", {
  id_grupo: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  // Columna heredada de la primera versión (cuando el grupo era de una sola
  // sección). Las temáticas globales la dejan vacía; se conserva para no
  // romper la tabla, pero ya no se usa para nada.
  id_seccion: { type: DataTypes.INTEGER, allowNull: true },
  nombre: { type: DataTypes.STRING(60), allowNull: false },
  // Define el orden en que aparecen los grupos en el selector del formulario.
  orden: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 }
}, {
  tableName: "grupo",
  timestamps: false
});

export default Grupo;
