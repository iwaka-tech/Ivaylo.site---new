import React from 'react';
import { ArticleListPage } from '../components/ArticleListPage';

export const Useful = () => (
  <ArticleListPage
    category="useful"
    eyebrow="Полезно"
    title="Мои експерименти и открития, които са толкова секретни, че ги няма и в класациите на клашъра готин. Разгледай:"
    tags={['Програмиране - задачи', 'Как да...', 'Интересно', 'Други']}
    emptyText="Все още няма ресурси тук."
  />
);
