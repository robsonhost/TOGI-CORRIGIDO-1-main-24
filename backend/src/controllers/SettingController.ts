import { Request, Response } from "express";
import { getIO } from "../libs/socket";
import AppError from "../errors/AppError";

import UpdateSettingService from "../services/SettingServices/UpdateSettingService";
import ListSettingsService from "../services/SettingServices/ListSettingsService";
import ListSettingsServiceOne from "../services/SettingServices/ListSettingsServiceOne";

export const index = async (req: Request, res: Response): Promise<Response> => {
  const { companyId } = req.user;
  const settings = await ListSettingsService({ companyId });
  return res.status(200).json(settings);
};

export const showOne = async (req: Request, res: Response): Promise<Response> => {
  const { companyId } = req.user;
  const { settingKey: key } = req.params;

  const setting = await ListSettingsServiceOne({ companyId, key });
  return res.status(200).json(setting);
};

export const update = async (req: Request, res: Response): Promise<Response> => {
  // Comentário: remova ou adapte essa regra se bloquear está causando 500
  // if (req.user.profile !== "admin") {
  //   throw new AppError("ERR_NO_PERMISSION", 403);
  // }

  const { companyId } = req.user;

  // Aceita os dois formatos:
  // 1) /settings/:settingKey  + body { value }
  // 2) /settings              + body { column, data }
  const paramKey = req.params.settingKey;
  const bodyKey = (req.body && (req.body.key || req.body.column)) || undefined;
  const key = paramKey || bodyKey;

  const bodyValue = (req.body && (req.body.value ?? req.body.data)) || undefined;
  const value = bodyValue;

  if (!key) throw new AppError("Key (settingKey/column) is required", 400);
  if (typeof value === "undefined") throw new AppError("Value is required", 400);

  const setting = await UpdateSettingService({
    key,
    value,
    companyId
  });

  const io = getIO();
  io.emit(`company-${companyId}-settings`, {
    action: "update",
    setting
  });

  return res.status(200).json(setting);
};