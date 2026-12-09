// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
const isAngularDevServer =
  typeof window !== 'undefined' && window.location.port === '4200';

export const environment = {
  apiBaseUrl: isAngularDevServer ? 'http://localhost:3001/api' : '/api',
};