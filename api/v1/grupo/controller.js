import { Grupo, Seccion } from "../models/index.js";

// Temáticas globales (Personajes, Eventos, Equipo de fútbol...). Un producto de
// cualquier sección puede llevar una; ya no pertenecen a una sección en particular.
const controller = {
  /**
   * GET /api/v1/grupo
   * Lista TODAS las temáticas, en el orden definido por la columna "orden".
   * (Se conservan los filtros ?clave=cd5 y ?id_seccion=6 por compatibilidad
   * con la versión anterior; con temáticas globales ya no devuelven nada.)
   * Es público (GET), igual que el resto del catálogo.
   */
  all: async (req, res, next) => {
    try {
      const { id_seccion, clave } = req.query;
      const where = {};
      if (id_seccion) where.id_seccion = id_seccion;

      // Si llega "clave", filtramos uniendo con la tabla seccion.
      const include = clave
        ? [{ model: Seccion, where: { clave }, attributes: ["id_seccion", "clave"] }]
        : [];

      const data = await Grupo.findAll({
        where,
        include,
        order: [["orden", "ASC"], ["nombre", "ASC"]]
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/grupo        (solo admin, lo valida apiGuard)
   * Body: { nombre, orden? }
   * Crea una temática nueva (global: no se liga a ninguna sección).
   */
  create: async (req, res, next) => {
    try {
      const { nombre, orden } = req.body;
      if (!nombre || !String(nombre).trim()) {
        return res.status(400).json({ message: "El nombre de la temática es obligatorio" });
      }

      const nuevo = await Grupo.create({
        nombre: String(nombre).trim(),
        orden: Number.isInteger(orden) ? orden : 0
      });
      res.status(201).json(nuevo);
    } catch (err) {
      if (err.name === "SequelizeUniqueConstraintError") {
        return res.status(409).json({ message: "Ya existe una temática con ese nombre" });
      }
      next(err);
    }
  },

  /**
   * DELETE /api/v1/grupo/:id   (solo admin)
   * Una temática con productos no se puede borrar (la llave foránea lo impide):
   * primero hay que borrar o mover sus productos.
   */
  remove: async (req, res, next) => {
    try {
      const { id } = req.params;
      const item = await Grupo.findByPk(id);
      if (!item) return res.status(404).json({ message: "Temática no encontrada" });
      await item.destroy();
      res.json({ message: "Temática eliminada", id });
    } catch (err) {
      if (err.name === "SequelizeForeignKeyConstraintError") {
        return res.status(409).json({ message: "Esta temática todavía tiene productos; muévelos o elimínalos primero" });
      }
      next(err);
    }
  }
};

export default controller;
