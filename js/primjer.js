// Uzorak ispričnice za pregled s izmišljenim podacima (bez pečata i potpisa).
export const primjer = async () => (await fetch('img/primjer-ispricnice.pdf')).blob();
