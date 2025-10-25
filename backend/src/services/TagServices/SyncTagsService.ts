//Corrigido por Pedro Figueiredo para a comunidade EquipeChat
import Tag from "../../models/Tag";
import ContactTag from "../../models/ContactTag";
import TicketTag from '../../models/TicketTag';

interface Request {
  tags: Tag[]; // Lista de tags para sincronizar
  contactId?: number; // ID do contato associado
  ticketId?: number; // ID do ticket associado
}

const SyncTags = async ({
  tags,
  contactId,
  ticketId,
}: Request): Promise<Tag[] | null> => {
  // Filtra tags associadas ao contato (kanban === 0)
  let contactTagList = [];
  let ticketTagList = [];
  contactTagList = tags
    .filter(tag => tag.kanban === 0)
    .map(tag => ({ tagId: tag.id, contactId }));

  ticketTagList = tags
    .filter(tag => tag.kanban === 1)
    .map(tag => ({ tagId: tag.id, ticketId }));

  if(contactId){
    if ( contactTagList && (contactTagList?.length > 0)) {
      await ContactTag.destroy({ where: { contactId } });
      await ContactTag.bulkCreate(contactTagList);
    } else {
      await ContactTag.destroy({ where: { contactId } });
    }
  }

  if(ticketId){
    if ( ticketTagList && (ticketTagList.length > 0)) {
      await TicketTag.destroy({ where: { ticketId } });
      await TicketTag.bulkCreate(ticketTagList);
    } else {
      await TicketTag.destroy({ where: { ticketId } });
    }
  }

  return tags; // Retorna as tags sincronizadas
};

export default SyncTags;
