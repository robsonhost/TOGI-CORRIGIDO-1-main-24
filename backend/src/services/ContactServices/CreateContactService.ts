import AppError from "../../errors/AppError";
import CompaniesSettings from "../../models/CompaniesSettings";
import Contact from "../../models/Contact";
import ContactCustomField from "../../models/ContactCustomField";
import Tag from '../../models/Tag';
import { logger } from "../../utils/logger";
import SyncTags from '../TagServices/SyncTagsService';

interface ExtraInfo extends ContactCustomField {
  name: string;
  value: string;
}

interface Request {
  name: string;
  number: string;
  email?: string;
  tags?:Tag[];
  profilePicUrl?: string;
  acceptAudioMessage?: boolean;
  active?: boolean;
  companyId: number;
  extraInfo?: ExtraInfo[];
  remoteJid?: string;
}

const CreateContactService = async ({
  name,
  number,
  email = "",
  tags = [],
  acceptAudioMessage,
  active,
  companyId,
  extraInfo = [],
  remoteJid= ""
}: Request): Promise<Contact> => {

    const numberExists = await Contact.findOne({
      where: { number, companyId }
    });
    if (numberExists) {

      throw new AppError("ERR_DUPLICATED_CONTACT");
    }

    const settings  = await CompaniesSettings.findOne({where:{
      companyId
    }})

    const { acceptAudioMessageContact } = settings;

    const contact = await Contact.create(
      {
        name,
        number,
        email,
        acceptAudioMessage: acceptAudioMessageContact === 'enabled' ? true : false,
        active,
        extraInfo,
        companyId,
        remoteJid
      },
      {
        include: ["extraInfo"]
      }
    );

    if(contact){
      SyncTags({tags, contactId:contact.id, ticketId:undefined})
    }

    return contact;

};

export default CreateContactService;
