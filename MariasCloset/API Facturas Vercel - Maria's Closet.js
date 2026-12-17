import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return res.status(500).json({ error: 'Falta la variable de entorno DATABASE_URL en Vercel' });
  }

  const sql = neon(connectionString);

  try {
    // 1. Obtener todas las facturas con sus artículos
    if (req.method === 'GET') {
      const facturas = await sql`SELECT * FROM public.facturas ORDER BY creado_en DESC`;
      const items = await sql`SELECT * FROM public.items_factura`;
      const data = facturas.map(f => ({
        ...f,
        items: items.filter(i => i.factura_id === f.id)
      }));
      return res.status(200).json(data);
    }

    // 2. Registrar nueva factura y descontar stock automáticamente
    if (req.method === 'POST') {
      const {
        numero_factura,
        cliente_nombre,
        cliente_telefono,
        cliente_id_doc,
        metodo_entrega,
        metodo_pago,
        direccion,
        total,
        items
      } = req.body;

      const [factura] = await sql`
        INSERT INTO public.facturas (
          numero_factura, cliente_nombre, cliente_telefono, cliente_id_doc,
          metodo_entrega, metodo_pago, direccion, total
        )
        VALUES (
          ${numero_factura}, ${cliente_nombre}, ${cliente_telefono || ''}, ${cliente_id_doc || ''},
          ${metodo_entrega || ''}, ${metodo_pago}, ${direccion || ''}, ${total}
        )
        RETURNING *
      `;

      for (const item of (items || [])) {
        await sql`
          INSERT INTO public.items_factura (
            factura_id, producto_id, nombre_producto, categoria, cantidad, precio_unitario, subtotal
          )
          VALUES (
            ${factura.id}, ${item.productId || null}, ${item.name}, ${item.category || ''},
            ${item.quantity}, ${item.price}, ${item.subtotal}
          )
        `;
        if (item.productId) {
          await sql`
            UPDATE public.productos
            SET stock = GREATEST(stock - ${item.quantity}, 0), actualizado_en = NOW()
            WHERE id = ${item.productId}
          `;
        }
      }

      return res.status(201).json(factura);
    }

    return res.status(405).json({ error: 'Método no permitido' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}