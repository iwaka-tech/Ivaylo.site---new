import React from 'react';
import { ArticleListPage } from '../components/ArticleListPage';

export const Useful = () => (
  <ArticleListPage
    category="useful"
    eyebrow="Полезно"
    title="Ресурси, инструменти и съвети, които ще ти влязат в работа"
    tags={['Програмиране - задачи', 'Как да...', 'Интересно', 'Други']}
    emptyText="Все още няма ресурси тук."
  />
);
