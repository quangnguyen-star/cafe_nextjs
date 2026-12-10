// Creates the rows the order-tracking QA suite starts from and prints one JSON object of their ids on stdout.
// Run with the app's runtime deps and env (DATABASE_URL): node - <qa-run-id> <qa-login-email> < scripts/qa-seed.cjs
// Every call makes new orders, tagged with the run id and a per-call nonce; the menu item is reused when present.
const { randomBytes } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");

const [runIdArg, loginEmail] = process.argv.slice(-2);
const runId = (runIdArg || "").trim();
if (!runId) throw new Error("qa-seed: the QA run id is required");
if (!/^qa\+[^@\s]+@[^@\s]+$/i.test(loginEmail || "")) throw new Error("qa-seed: QA_LOGIN_EMAIL must be a qa+* address");

const nonce = randomBytes(3).toString("hex");
const tag = `QA RUN ${runId}`;
const slugPart = runId.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "run";
const otherEmail = `qa+${slugPart}-other-${nonce}@${loginEmail.split("@")[1]}`;

async function main() {
  const prisma = new PrismaClient();
  try {
    const owner = await prisma.user.upsert({
      where: { email: loginEmail },
      create: { email: loginEmail, name: "QA User", role: "CUSTOMER" },
      update: {},
    });
    const other = await prisma.user.create({
      data: { email: otherEmail, name: "QA Other User", role: "CUSTOMER" },
    });

    const category = await prisma.category.upsert({
      where: { slug: `qa-${slugPart}` },
      create: { name: `${tag} category`, slug: `qa-${slugPart}` },
      update: {},
    });
    const item = await prisma.item.upsert({
      where: { slug: `qa-${slugPart}-item` },
      create: {
        name: `${tag} item`,
        slug: `qa-${slugPart}-item`,
        basePrice: 4.5,
        categoryId: category.id,
      },
      update: { active: true },
    });

    async function order(user, status, label) {
      const created = await prisma.order.create({
        data: {
          type: "pickup",
          status,
          name: `${tag} ${label} ${nonce}`,
          phone: "5550100",
          total: item.basePrice,
          userId: user.id,
          items: {
            create: [{ itemId: item.id, name: item.name, quantity: 1, price: item.basePrice }],
          },
        },
      });
      return created.id;
    }

    const customerKey = owner.id;
    const promoBase = `QA${slugPart.replace(/-/g, "").toUpperCase()}${nonce.toUpperCase()}`;
    async function promo(suffix) {
      return prisma.promoCode.create({
        data: { code: `${promoBase}${suffix}`, type: "PERCENT", value: 10, perCustomerLimit: 1, maxUses: 100 },
      });
    }
    const promoCart = await promo("C");
    const promoOrder = await promo("O");
    const promoCancel = await promo("X");
    const promoOrderRow = await prisma.order.create({
      data: {
        type: "pickup",
        status: "NEW",
        name: `${tag} promo ${nonce}`,
        phone: "5550100",
        subtotal: item.basePrice,
        discountAmount: Math.round(item.basePrice * 10) / 100,
        promoCode: promoCancel.code,
        total: Math.round(item.basePrice * 90) / 100,
        userId: owner.id,
        items: { create: [{ itemId: item.id, name: item.name, quantity: 1, price: item.basePrice }] },
      },
    });
    await prisma.promoRedemption.create({
      data: { promoId: promoCancel.id, orderId: promoOrderRow.id, customerKey },
    });

    // Loyalty fields (CN5-31) may not exist in an older schema; the loyalty keys are then left out of the output.
    const loyalty = {};
    try {
      await prisma.user.update({ where: { id: owner.id }, data: { loyaltyPoints: 500 } });
      const earnOrder = await order(owner, "NEW", "loyalty earn");
      const cancelOrder = await prisma.order.create({
        data: {
          type: "pickup",
          status: "NEW",
          name: `${tag} loyalty cancel ${nonce}`,
          phone: "5550100",
          subtotal: item.basePrice,
          discountAmount: 2,
          pointsRedeemed: 200,
          total: Math.round((item.basePrice - 2) * 100) / 100,
          userId: owner.id,
          items: { create: [{ itemId: item.id, name: item.name, quantity: 1, price: item.basePrice }] },
        },
      });
      const earnedOrder = await prisma.order.create({
        data: {
          type: "pickup",
          status: "COMPLETED",
          name: `${tag} loyalty earned ${nonce}`,
          phone: "5550100",
          total: item.basePrice,
          pointsEarned: Math.floor(item.basePrice),
          userId: owner.id,
          items: { create: [{ itemId: item.id, name: item.name, quantity: 1, price: item.basePrice }] },
        },
      });
      await prisma.loyaltyTransaction.create({
        data: { userId: owner.id, orderId: earnedOrder.id, type: "EARN", points: Math.floor(item.basePrice) },
      });
      loyalty.loyalty_earned_order_id = earnedOrder.id;
      loyalty.loyalty_earn_order_id = earnOrder;
      loyalty.loyalty_cancel_order_id = cancelOrder.id;
    } catch (err) {
      console.error("qa-seed: loyalty rows skipped:", err.message);
    }

    const out = {
      ...loyalty,
      item_id: item.id,
      item_name: item.name,
      promo_cart_code: promoCart.code,
      promo_order_code: promoOrder.code,
      promo_cancel_code: promoCancel.code,
      promo_cancel_order_id: promoOrderRow.id,
      order_own_new_id: await order(owner, "NEW", "own new"),
      order_own_poll_id: await order(owner, "NEW", "own poll"),
      order_own_cancel_id: await order(owner, "NEW", "own cancel"),
      order_own_preparing_id: await order(owner, "PREPARING", "own preparing"),
      order_other_id: await order(other, "NEW", "other"),
      order_admin_status_id: await order(owner, "NEW", "admin status"),
      order_admin_cancel_id: await order(owner, "NEW", "admin cancel"),
      item_slug: item.slug,
    };
    process.stdout.write(`${JSON.stringify(out)}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
