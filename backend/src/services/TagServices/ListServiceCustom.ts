import { Op, Sequelize } from "sequelize";
import Tag from "../../models/Tag";
import Contact from "../../models/Contact";
import { serializedTag } from '../../types/tag.type';

interface Request {
  companyId: number;
  searchParam?: string;
  kanban?: number;
}


const ListServiceCustom = async ({
  companyId,
  searchParam,
  kanban = 0
}: Request): Promise<serializedTag[]> => {
  let whereCondition = {};

  if (searchParam) {
    whereCondition = {
      [Op.or]: [
        { name: { [Op.like]: `%${searchParam}%` } },
        { color: { [Op.like]: `%${searchParam}%` } }
      ]
    };
  }

  if(kanban){
    whereCondition = {...whereCondition, kanban}
  }

  const Qrytags = await Tag.findAll({
    where: { ...whereCondition, companyId},
    order: [["name", "ASC"]],
    include: [
      {
        model: Contact,
        as: "contacts"
      }
    ],
    attributes: {
      exclude: ["createdAt", "updatedAt"],
      include: [
        [Sequelize.fn("COUNT", Sequelize.col("contacts.id")), "contactsCount"]
      ]
    },
    group: [
      "Tag.id",
      "contacts.ContactTag.tagId",
      "contacts.ContactTag.contactId",
      "contacts.ContactTag.createdAt",
      "contacts.ContactTag.updatedAt",
      "contacts.id"
    ]
  });

  const tags = Qrytags.map((element: serializedTag)=> {
    return {
      id: element.id,
      name: element.name,
      color: element.color,
      kanban: element.kanban,
      companyId: element.companyId,
      contactsCount: element?.contactsCount ? element?.contactsCount : 0
    }
  });

  return tags;
};

export default ListServiceCustom;
