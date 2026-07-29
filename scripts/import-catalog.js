const { MongoClient } = require("mongodb");
const { PrismaClient } = require("../app/generated/prisma");

const db = new PrismaClient();

// The source catalogue has no free-text description, so build a short one
// from the fields it does have (category, colour, dimensions).
function buildDescription(doc) {
  const bits = [];

  if (doc.category) bits.push(doc.category);

  if (Array.isArray(doc.colours) && doc.colours.length > 0) {
    bits.push(`colour: ${doc.colours.join(", ")}`);
  }

  const dims = [];
  if (doc.width != null) dims.push(`W${doc.width}`);
  if (doc.depth != null) dims.push(`D${doc.depth}`);
  if (doc.height != null) dims.push(`H${doc.height}`);
  if (dims.length > 0) bits.push(`${dims.join(" × ")} cm`);

  return bits.length > 0 ? `${bits.join(". ")}.` : "Furniture item.";
}

// The source catalogue has no stock/inventory field. Since we don't have real
// stock data, derive a stable placeholder count (3-30) from the item id, so
// re-running the import doesn't make stock numbers jump around randomly.
function stockFor(itemId) {
  let hash = 0;
  for (const char of String(itemId)) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return 3 + (hash % 28);
}

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not set — check your .env file.");
  }

  const existingOrders = await db.order.count();
  if (existingOrders > 0) {
    throw new Error(
      `Refusing to replace products: ${existingOrders} order(s) already exist and reference ` +
        "products. Clear orders first if you really want to reimport the catalogue."
    );
  }

  const mongo = new MongoClient(process.env.MONGODB_URI);
  await mongo.connect();

  const sourceDocs = await mongo.db().collection("catalog").find().toArray();
  console.log(`Fetched ${sourceDocs.length} items from the source catalogue.`);

  const products = sourceDocs.map((doc) => ({
    sourceId: doc.item_id,
    name: doc.product_name,
    description: buildDescription(doc),
    price: doc.price,
    stock: stockFor(doc.item_id),
    imageUrl: `data:${doc.image_mime_type || "image/jpeg"};base64,${doc.image_url}`,
  }));

  await db.product.deleteMany();

  const BATCH_SIZE = 100;
  for (let i = 0; i < products.length; i += BATCH_SIZE) {
    const batch = products.slice(i, i + BATCH_SIZE);
    await db.product.createMany({ data: batch });
    console.log(`Imported ${Math.min(i + BATCH_SIZE, products.length)}/${products.length}`);
  }

  console.log(`Done — ${products.length} products loaded from the real catalogue.`);

  await mongo.close();
  await db.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
