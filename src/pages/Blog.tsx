import React from 'react';
import { ArticleListPage } from '../components/ArticleListPage';

export const Blog = () => (
  <ArticleListPage
    category="blog"
    eyebrow="Тефтера ми"
    title="Охооо"
    tags={['Преживявания', 'Мнения', 'Творби', 'Други']}
    emptyText="Все още няма статии тук."
  />
);
