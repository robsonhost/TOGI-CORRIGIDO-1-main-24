// src/hooks/useSettings/companySettings.js
// Code in English, comentários em português

import api from "../../services/api";

const useCompanySettings = () => {

  // Busca todas as configs da empresa atual
  const getAll = async () => {
    const { data } = await api.get("/settings");
    return data;
  };

  // Busca 1 config específica pela key
  const get = async ({ key }) => {
    const { data } = await api.get(`/settings/${key}`);
    return data;
  };

  // Atualiza/cria uma config. 
  // Front chama: update({ column: "mpaccesstoken", data: token })
  const update = async ({ column, data }) => {
    const { data: responseData } = await api.put(`/settings/${column}`, {
      value: data
    });
    return responseData;
  };

  return {
    getAll,
    get,
    update
  };
};

export default useCompanySettings;
