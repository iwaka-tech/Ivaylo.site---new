import React from 'react';
import { ArticleListPage } from '../components/ArticleListPage';

export const Blog = () => (
  <ArticleListPage
    category="blog"
    eyebrow="Блог"
    title="Мисли, истории и технологични открития"
    tags={['Преживявания', 'Мнения', 'Творби', 'Други']}
    emptyText="Все още няма статии тук."
  />
);
