import Message from "../models/Message";
import Ticket from "../models/Ticket";
import { Op } from "sequelize";
import { getIO } from "../libs/socket";
import Contact from "../models/Contact";
import User from "../models/User";
import Queue from "../models/Queue";
import Whatsapp from "../models/Whatsapp";
import Tag from "../models/Tag";

/**
 * Atualiza um ticket a partir do remoteJid da última mensagem encontrada.
 * @param remoteJid  JID remoto (ex: "5511999999999@s.whatsapp.net")
 * @param queue      ID da fila para onde o ticket irá
 * @param user       ID do usuário responsável
 * @param statusText Novo status do ticket ("open", "pending", etc.)
 * @param unread     Quantidade de mensagens não lidas
 */
export const updateTicketByRemoteJid = async (
  remoteJid: string,
  queue: number,
  user: number,
  statusText: string,
  unread: number
): Promise<void> => {
  // Busca a última mensagem desse remoteJid
  const message = await Message.findOne({
    where: {
      remoteJid: {
        [Op.like]: `%${remoteJid}%`
      }
    },
    order: [["createdAt", "DESC"]]
  });

  if (!message) return;

  const ticketId = message.ticketId;

  const ticket = await Ticket.findOne({
    where: { id: ticketId },
    include: [
      {
        model: Contact,
        as: "contact",
        attributes: ["id", "name", "number", "profilePicUrl"],
        include: ["extraInfo"]
      },
      {
        model: User,
        as: "user",
        attributes: ["id", "name"]
      },
      {
        model: Queue,
        as: "queue",
        attributes: ["id", "name", "color"]
      },
      {
        model: Whatsapp,
        as: "whatsapp",
        attributes: ["name"]
      },
      {
        model: Tag,
        as: "tags",
        attributes: ["id", "name", "color"]
      }
    ]
  });

  if (!ticket) return;

  await ticket.update({
    status: statusText,
    queueId: queue,
    userId: user,
    unreadMessages: unread
  });

  const io = getIO();

  io.to(ticket.id.toString()).emit(`company-${ticket.companyId}-ticket`, {
    action: "update",
    ticket
  });
};
