import { PrismaClient } from "@/generated/prisma/client";

const CHECK_INTERVAL_MS = 30 * 1000;

async function checkElections(prisma: PrismaClient) {
  const now = new Date();

  const toStart = await prisma.election.findMany({
    where: {
      startedAt: { lte: now },
      endedAt: null,
    },
  });

  for (const election of toStart) {
    console.log(`Starting election ${election.id}`);
    // Notify voters, enable voting API via auth
    await prisma.election.update({
      where: { id: election.id },
      data: {},
    });
  }

  const toEnd = await prisma.election.findMany({
    where: {
      endedAt: { lte: now },
      startedAt: { not: null },
    },
  });

  for (const election of toEnd) {
    console.log(`Ending election ${election.id}`);
    // You could trigger tally computation here
    await prisma.election.update({
      where: { id: election.id },
      data: {},
    });
  }
}

setInterval(checkElections, CHECK_INTERVAL_MS);
console.log("Election scheduler started...");