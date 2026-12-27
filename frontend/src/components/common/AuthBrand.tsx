import React from 'react';

/** Marca no alto das telas de entrada (login, cadastro, super-admin). */
const AuthBrand: React.FC<{ badge?: string }> = ({ badge }) => (
  <div className="flex items-center gap-3">
    <img src="/marca/logo-principal.webp" alt="MercadoFlow" width={180} height={44} style={{ width: 180, height: 'auto' }} className="mr-auto" />
    {badge ? <span className="rounded-full px-3 py-1 text-[13px] font-bold" style={{ background: '#d6f7e0', color: '#004831' }}>{badge}</span> : null}
  </div>
);

export default AuthBrand;
