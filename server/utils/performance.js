export const DAILY_COMPLETION_AMOUNT = 303;

export function dailyMoneyUsed(totalBlocks, completedBlocks) {
  return totalBlocks > 0 && completedBlocks === totalBlocks ? DAILY_COMPLETION_AMOUNT : 0;
}
