import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return res.status(500).json({ error: 'Falta la variable de entorno DATABASE_URL en Vercel' });
  }

  const sql = neon(connectionString);

  try {
    // 1. Obtener todos los productos activos
    if (req.method === 'GET') {
      const rows = await sql`
        SELECT * FROM public.productos
        WHERE activo = TRUE
        ORDER BY creado_en DESC
      `;
      return res.status(200).json(rows);
    }

    // 2. Crear un nuevo producto
    if (req.method === 'POST') {
      const { nombre, descripcion, categoria, precio, stock, imagen_url } = req.body;
      const [row] = await sql`
        INSERT INTO public.productos (nombre, descripcion, categoria, precio, stock, imagen_url)
        VALUES (${nombre}, ${descripcion || ''}, ${categoria}, ${precio}, ${stock}, ${imagen_url || ''})
        RETURNING *
      `;
      return res.status(201).json(row);
    }

    // 3. Actualizar un producto existente
    if (req.method === 'PUT') {
      const { id, nombre, descripcion, categoria, precio, stock, imagen_url } = req.body;
      if (!id) return res.status(400).json({ error: 'ID de producto requerido' });
      const [row] = await sql`
        UPDATE public.productos
        SET nombre = ${nombre},
            descripcion = ${descripcion || ''},
            categoria = ${categoria},
            precio = ${precio},
            stock = ${stock},
            imagen_url = ${imagen_url || ''},
            actualizado_en = NOW()
        WHERE id = ${id}
        RETURNING *
      `;
      return res.status(200).json(row);
    }

    // 4. Eliminar un producto (borrado lógico)
    if (req.method === 'DELETE') {
      const id = req.query.id || (req.body && req.body.id);
      if (!id) return res.status(400).json({ error: 'ID de producto requerido' });
      await sql`UPDATE public.productos SET activo = FALSE WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Método no permitido' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}