import { checkAndRunHourlyDistanceReminder } from '../../src/lib/pushServerEngine';

export const handler = async () => {
  try {
    const result = await checkAndRunHourlyDistanceReminder();
    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true, ...result })
    };
  } catch (err: unknown) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        ok: false,
        error: (err as Error)?.message || 'Scheduled check failed'
      })
    };
  }
};
