export function printMessage(message, logger = console, color = (value) => value) {
  // Isi pesan dan kredensial tidak dicetak ke log.
  logger.info(color(`[pesan] ${message.isGroup ? 'grup' : 'pribadi'} | ${message.text.length} karakter`));
}
